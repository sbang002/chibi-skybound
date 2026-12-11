using System;
using System.Collections.Generic;
using System.IO;
using System.IO.Compression;
using System.Text.RegularExpressions;
using UnityEngine;

namespace ChibiSkybound
{
    /// <summary>
    /// Decodes the sculpted 3D Chibi characters and 12 biome environment/animal/obstacle
    /// binary meshes from StreamingAssets/ChibiAssets directly into native Unity Meshes.
    /// </summary>
    public static class ChibiAssetLoader
    {
        public class LoadedAsset
        {
            public Mesh mesh;
            public Material material;
            public float worldH = 1.5f;
        }

        private static readonly Dictionary<string, LoadedAsset> _cache = new Dictionary<string, LoadedAsset>();
        private static Shader _toonShader;

        public static Shader GetToonShader()
        {
            if (_toonShader == null)
            {
                _toonShader = Shader.Find("ChibiSkybound/ChibiToonOutline");
                if (_toonShader == null) _toonShader = Shader.Find("Standard");
            }
            return _toonShader;
        }

        public static Material CreateTerrainMaterial(Color color, bool painterly = true, float outlineWidth = 0f, float unlitMix = 0f)
        {
            Color autoSide = Color.Lerp(color * 0.56f, new Color(0.46f, 0.35f, 0.27f), 0.52f);
            return CreateTerrainMaterial(color, autoSide, painterly, outlineWidth, unlitMix);
        }

        public static Material CreateTerrainMaterial(Color topColor, Color sideColor, bool painterly = true, float outlineWidth = 0f, float unlitMix = 0f)
        {
            var mat = new Material(GetToonShader());
            mat.SetColor("_Color", topColor);
            mat.SetColor("_SideColor", sideColor);
            mat.SetFloat("_UseVertexColor", 0f);
            mat.SetFloat("_PainterlyTerrain", painterly ? 1f : 0f);
            mat.SetFloat("_WaterMode", 0f);
            mat.SetFloat("_OutlineWidth", outlineWidth);
            mat.SetFloat("_UnlitMix", unlitMix);
            return mat;
        }

        public static Material CreateWaterMaterial(Color color)
        {
            var mat = new Material(GetToonShader());
            mat.SetColor("_Color", color);
            mat.SetColor("_SideColor", color * 0.7f);
            mat.SetFloat("_UseVertexColor", 0f);
            mat.SetFloat("_PainterlyTerrain", 0f);
            mat.SetFloat("_WaterMode", 1f);
            mat.SetFloat("_OutlineWidth", 0f);
            mat.SetFloat("_UnlitMix", 0.08f);
            return mat;
        }

        public static Material CreateSkyMaterial(BiomeTheme theme)
        {
            var shader = Shader.Find("ChibiSkybound/SkyboundSkybox");
            if (shader == null) return null;
            var mat = new Material(shader);
            Color zenith  = Color.Lerp(theme.skyColor, new Color(0.18f, 0.48f, 0.92f), 0.45f);
            Color horizon = Color.Lerp(theme.fogColor, new Color(1.00f, 0.97f, 0.90f), 0.35f);
            Color ground  = Color.Lerp(theme.fogColor, theme.skyColor, 0.25f);
            Color sunCol  = (theme.id == BiomeId.Desert)
                ? new Color(1.00f, 0.92f, 0.72f)
                : (theme.id == BiomeId.Arctic ? new Color(0.96f, 0.98f, 1.00f) : new Color(1.00f, 0.97f, 0.84f));
            mat.SetColor("_ZenithColor", zenith);
            mat.SetColor("_HorizonColor", horizon);
            mat.SetColor("_GroundColor", ground);
            mat.SetColor("_SunColor", sunCol);
            mat.SetVector("_SunDir", new Vector4(0.45f, 0.36f, -0.82f, 0f));
            mat.SetColor("_CloudTint", new Color(1.00f, 0.99f, 0.96f));
            return mat;
        }

        public static LoadedAsset LoadHero(string key)
        {
            string cacheKey = "hero_" + key;
            if (_cache.TryGetValue(cacheKey, out var cached)) return cached;

            string root = Path.Combine(Application.streamingAssetsPath, "ChibiAssets");
            string metaPath = Path.Combine(root, "meta.json");
            string binPath  = Path.Combine(root, key + ".bin.gz");
            string texPath  = Path.Combine(root, key + ".png");

            if (!File.Exists(metaPath) || !File.Exists(binPath))
                return null;

            string json = File.ReadAllText(metaPath);
            if (!TryParseSubMeta(json, key, out int vCount, out int iCount, out Vector3 pMin, out Vector3 pScale, out float worldH))
                return null;

            byte[] raw = ReadGzip(binPath);
            int off = 0;
            var verts = new Vector3[vCount];
            var uvs   = new Vector2[vCount];
            var nrms  = new Vector3[vCount];
            var tris  = new int[iCount];

            const float inv16 = 1f / 65535f;
            const float inv7  = 1f / 127f;

            for (int i = 0; i < vCount; i++)
            {
                ushort px = BitConverter.ToUInt16(raw, off); off += 2;
                ushort py = BitConverter.ToUInt16(raw, off); off += 2;
                ushort pz = BitConverter.ToUInt16(raw, off); off += 2;
                verts[i] = new Vector3(
                    pMin.x + px * inv16 * pScale.x,
                    pMin.y + py * inv16 * pScale.y,
                    pMin.z + pz * inv16 * pScale.z
                );
            }
            for (int i = 0; i < vCount; i++)
            {
                ushort u = BitConverter.ToUInt16(raw, off); off += 2;
                ushort v = BitConverter.ToUInt16(raw, off); off += 2;
                uvs[i] = new Vector2(u * inv16, 1f - v * inv16);
            }
            for (int i = 0; i < iCount; i++)
            {
                tris[i] = BitConverter.ToUInt16(raw, off); off += 2;
            }
            for (int i = 0; i < vCount; i++)
            {
                sbyte nx = (sbyte)raw[off++];
                sbyte ny = (sbyte)raw[off++];
                sbyte nz = (sbyte)raw[off++];
                nrms[i] = new Vector3(nx * inv7, ny * inv7, nz * inv7).normalized;
            }

            var mesh = new Mesh { name = "Chibi_" + key };
            if (vCount > 65000) mesh.indexFormat = UnityEngine.Rendering.IndexFormat.UInt32;
            mesh.vertices = verts;
            mesh.uv = uvs;
            mesh.normals = nrms;
            mesh.triangles = tris;
            mesh.RecalculateBounds();

            var mat = new Material(GetToonShader());
            mat.SetColor("_Color", Color.white);
            mat.SetFloat("_UseVertexColor", 0f);
            mat.SetFloat("_PainterlyTerrain", 0f);
            mat.SetFloat("_OutlineWidth", 0.014f);
            if (File.Exists(texPath))
            {
                var tex = new Texture2D(2, 2, TextureFormat.RGBA32, true);
                tex.LoadImage(File.ReadAllBytes(texPath));
                mat.SetTexture("_MainTex", tex);
            }

            var asset = new LoadedAsset { mesh = mesh, material = mat, worldH = 1.85f };
            _cache[cacheKey] = asset;
            return asset;
        }

        public static LoadedAsset LoadWorldProp(string key)
        {
            string cacheKey = "world_" + key;
            if (_cache.TryGetValue(cacheKey, out var cached)) return cached;

            string root = Path.Combine(Application.streamingAssetsPath, "ChibiAssets", "world");
            string metaPath = Path.Combine(root, "world_meta.json");
            string binPath  = Path.Combine(root, key + ".bin.gz");

            if (!File.Exists(metaPath) || !File.Exists(binPath))
                return null;

            string json = File.ReadAllText(metaPath);
            if (!TryParseSubMeta(json, key, out int vCount, out int iCount, out Vector3 pMin, out Vector3 pScale, out float worldH))
                return null;

            byte[] raw = ReadGzip(binPath);
            int off = 0;
            var verts = new Vector3[vCount];
            var tris  = new int[iCount];
            var nrms  = new Vector3[vCount];
            var cols  = new Color[vCount];

            const float inv16 = 1f / 65535f;
            const float inv7  = 1f / 127f;
            const float inv8  = 1f / 255f;

            for (int i = 0; i < vCount; i++)
            {
                ushort px = BitConverter.ToUInt16(raw, off); off += 2;
                ushort py = BitConverter.ToUInt16(raw, off); off += 2;
                ushort pz = BitConverter.ToUInt16(raw, off); off += 2;
                verts[i] = new Vector3(
                    pMin.x + px * inv16 * pScale.x,
                    pMin.y + py * inv16 * pScale.y,
                    pMin.z + pz * inv16 * pScale.z
                );
            }
            for (int i = 0; i < iCount; i++)
            {
                tris[i] = BitConverter.ToUInt16(raw, off); off += 2;
            }
            for (int i = 0; i < vCount; i++)
            {
                sbyte nx = (sbyte)raw[off++];
                sbyte ny = (sbyte)raw[off++];
                sbyte nz = (sbyte)raw[off++];
                nrms[i] = new Vector3(nx * inv7, ny * inv7, nz * inv7).normalized;
            }
            for (int i = 0; i < vCount; i++)
            {
                byte r = raw[off++];
                byte g = raw[off++];
                byte b = raw[off++];
                cols[i] = new Color(r * inv8, g * inv8, b * inv8, 1f);
            }

            var mesh = new Mesh { name = "World_" + key };
            if (vCount > 65000) mesh.indexFormat = UnityEngine.Rendering.IndexFormat.UInt32;
            mesh.vertices = verts;
            mesh.normals = nrms;
            mesh.colors = cols;
            mesh.triangles = tris;
            mesh.RecalculateBounds();

            var mat = new Material(GetToonShader());
            mat.SetColor("_Color", Color.white);
            mat.SetFloat("_UseVertexColor", 1f);
            mat.SetFloat("_PainterlyTerrain", 0f);
            mat.SetFloat("_OutlineWidth", 0.008f);

            var asset = new LoadedAsset { mesh = mesh, material = mat, worldH = worldH > 0.1f ? worldH : 1.5f };
            _cache[cacheKey] = asset;
            return asset;
        }

        private static string _prefabMetaJson;

        public static LoadedAsset LoadPrefab(string key, float outlineWidth = 0.012f, bool painterly = false, float unlitMix = 0f, Color? tintOverride = null)
        {
            string tintKey = tintOverride.HasValue ? $"_{tintOverride.Value.r:F2}_{tintOverride.Value.g:F2}_{tintOverride.Value.b:F2}" : "";
            string cacheKey = $"prefab_{key}_{outlineWidth:F3}_{(painterly ? 1 : 0)}_{unlitMix:F2}{tintKey}";
            if (_cache.TryGetValue(cacheKey, out var cached)) return cached;

            string root = Path.Combine(Application.streamingAssetsPath, "ChibiAssets", "prefabs");
            string metaPath = Path.Combine(root, "prefabs_meta.json");
            string binPath  = Path.Combine(root, key + ".bin.gz");

            if (!File.Exists(metaPath) || !File.Exists(binPath))
                return null;

            if (_prefabMetaJson == null)
                _prefabMetaJson = File.ReadAllText(metaPath);

            if (!TryParseSubMeta(_prefabMetaJson, key, out int vCount, out int iCount, out Vector3 pMin, out Vector3 pScale, out float worldH))
                return null;

            string meshCacheKey = "prefab_mesh_" + key;
            Mesh mesh;
            if (_cache.TryGetValue(meshCacheKey, out var meshHolder) && meshHolder.mesh != null)
            {
                mesh = meshHolder.mesh;
            }
            else
            {
                byte[] raw = ReadGzip(binPath);
                int off = 0;
                var verts = new Vector3[vCount];
                var tris  = new int[iCount];
                var nrms  = new Vector3[vCount];
                var cols  = new Color[vCount];

                const float inv16 = 1f / 65535f;
                const float inv7  = 1f / 127f;
                const float inv8  = 1f / 255f;
                bool useU32 = vCount > 65535;

                for (int i = 0; i < vCount; i++)
                {
                    ushort px = BitConverter.ToUInt16(raw, off); off += 2;
                    ushort py = BitConverter.ToUInt16(raw, off); off += 2;
                    ushort pz = BitConverter.ToUInt16(raw, off); off += 2;
                    verts[i] = new Vector3(
                        pMin.x + px * inv16 * pScale.x,
                        pMin.y + py * inv16 * pScale.y,
                        pMin.z + pz * inv16 * pScale.z
                    );
                }
                for (int i = 0; i < iCount; i++)
                {
                    if (useU32) { tris[i] = (int)BitConverter.ToUInt32(raw, off); off += 4; }
                    else        { tris[i] = BitConverter.ToUInt16(raw, off); off += 2; }
                }
                for (int i = 0; i < vCount; i++)
                {
                    sbyte nx = (sbyte)raw[off++];
                    sbyte ny = (sbyte)raw[off++];
                    sbyte nz = (sbyte)raw[off++];
                    nrms[i] = new Vector3(nx * inv7, ny * inv7, nz * inv7).normalized;
                }
                for (int i = 0; i < vCount; i++)
                {
                    byte r = raw[off++];
                    byte g = raw[off++];
                    byte b = raw[off++];
                    cols[i] = new Color(r * inv8, g * inv8, b * inv8, 1f);
                }

                mesh = new Mesh { name = "Prefab_" + key };
                if (vCount > 65000) mesh.indexFormat = UnityEngine.Rendering.IndexFormat.UInt32;
                mesh.vertices = verts;
                mesh.normals = nrms;
                mesh.colors = cols;
                mesh.triangles = tris;
                mesh.RecalculateBounds();
                _cache[meshCacheKey] = new LoadedAsset { mesh = mesh, worldH = worldH };
            }

            var mat = new Material(GetToonShader());
            mat.SetColor("_Color", tintOverride ?? Color.white);
            mat.SetColor("_SideColor", Color.white);
            mat.SetColor("_OutlineColor", new Color(0.18f, 0.13f, 0.12f, 1f)); // Warm-espresso Chibi ink!
            mat.SetFloat("_UseVertexColor", 1f);
            mat.SetFloat("_PainterlyTerrain", painterly ? 1f : 0f);
            mat.SetFloat("_WaterMode", 0f);
            mat.SetFloat("_OutlineWidth", outlineWidth);
            mat.SetFloat("_UnlitMix", unlitMix);

            var asset = new LoadedAsset { mesh = mesh, material = mat, worldH = worldH > 0.1f ? worldH : 1f };
            _cache[cacheKey] = asset;
            return asset;
        }

        private static byte[] ReadGzip(string path)
        {
            using (var fs = File.OpenRead(path))
            using (var gz = new GZipStream(fs, CompressionMode.Decompress))
            using (var ms = new MemoryStream())
            {
                gz.CopyTo(ms);
                return ms.ToArray();
            }
        }

        private static bool TryParseSubMeta(string json, string key, out int vCount, out int iCount, out Vector3 pMin, out Vector3 pScale, out float worldH)
        {
            vCount = 0; iCount = 0; pMin = Vector3.zero; pScale = Vector3.one; worldH = 1.5f;
            int idx = json.IndexOf("\"" + key + "\"", StringComparison.Ordinal);
            if (idx < 0) return false;
            string slice = json.Substring(idx, Math.Min(600, json.Length - idx));

            var mv = Regex.Match(slice, "\"vCount\"\\s*:\\s*(\\d+)");
            var mi = Regex.Match(slice, "\"iCount\"\\s*:\\s*(\\d+)");
            var mMin = Regex.Match(slice, "\"pMin\"\\s*:\\s*\\[\\s*([-\\d.eE]+)\\s*,\\s*([-\\d.eE]+)\\s*,\\s*([-\\d.eE]+)\\s*\\]");
            var mSc  = Regex.Match(slice, "\"pScale\"\\s*:\\s*\\[\\s*([-\\d.eE]+)\\s*,\\s*([-\\d.eE]+)\\s*,\\s*([-\\d.eE]+)\\s*\\]");
            var mWh  = Regex.Match(slice, "\"worldH\"\\s*:\\s*([-\\d.eE]+)");

            if (!mv.Success || !mi.Success || !mMin.Success || !mSc.Success) return false;
            vCount = int.Parse(mv.Groups[1].Value);
            iCount = int.Parse(mi.Groups[1].Value);
            pMin = new Vector3(
                float.Parse(mMin.Groups[1].Value, System.Globalization.CultureInfo.InvariantCulture),
                float.Parse(mMin.Groups[2].Value, System.Globalization.CultureInfo.InvariantCulture),
                float.Parse(mMin.Groups[3].Value, System.Globalization.CultureInfo.InvariantCulture)
            );
            pScale = new Vector3(
                float.Parse(mSc.Groups[1].Value, System.Globalization.CultureInfo.InvariantCulture),
                float.Parse(mSc.Groups[2].Value, System.Globalization.CultureInfo.InvariantCulture),
                float.Parse(mSc.Groups[3].Value, System.Globalization.CultureInfo.InvariantCulture)
            );
            if (mWh.Success)
                worldH = float.Parse(mWh.Groups[1].Value, System.Globalization.CultureInfo.InvariantCulture);
            return true;
        }
    }
}
