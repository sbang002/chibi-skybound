using UnityEngine;

namespace ChibiSkybound
{
    public class SpinProp : MonoBehaviour
    {
        public Vector3 axis = Vector3.forward;
        public float speedDeg = 32f;
        private void Update() => transform.Rotate(axis, speedDeg * Time.deltaTime, Space.Self);
    }

    /// <summary>
    /// Builds each chapter's It Takes Two-style winding S-curve adventure map using the
    /// sculpted Chibi Genshin-style 3D prefabs from the Chibi Skybound Art & 3D Sketchbook:
    /// - Sculpted biome islands (grass_island / sand_island / ice_island / coral_island) & wood_bridge
    /// - Iconic Mondstadt Windmill (with spinning sails), Teleport Waypoint Spires, Ruin Arches & Summit Goal Arch
    /// - Exact-replica Genshin Ruin Seal Gates + Bollards, Rose Mushroom Bounce Pads, 5-Point Stars & Warp Portals
    /// - Biome ground flora (flower tufts, mushroom clusters, lanterns, desert urns/agave, mini snowmen, pearl clams)
    /// </summary>
    public class WindingLevelBuilder : MonoBehaviour
    {
        private Transform _worldRoot;
        private readonly System.Collections.Generic.Dictionary<string, Material> _matCache = new System.Collections.Generic.Dictionary<string, Material>();
        private System.Random _rng;
        public Vector3 GoalPosition { get; private set; }
        public int TotalStars { get; private set; }

        private Material GetCachedMat(string key, System.Func<Material> factory)
        {
            if (!_matCache.TryGetValue(key, out var mat) || mat == null)
            {
                mat = factory();
                _matCache[key] = mat;
            }
            return mat;
        }

        private static string GetIslandPrefabKey(BiomeId b)
        {
            switch (b)
            {
                case BiomeId.Desert: return "sand_island";
                case BiomeId.Arctic: return "ice_island";
                case BiomeId.Ocean:  return "coral_island";
                default:             return "grass_island";
            }
        }

        private static string GetCliffPrefabKey(BiomeId b)
        {
            switch (b)
            {
                case BiomeId.Desert: return "cliff_desert";
                case BiomeId.Arctic: return "cliff_arctic";
                case BiomeId.Ocean:  return "cliff_ocean";
                default:             return "cliff_forest";
            }
        }

        private static string GetLanternPrefabKey(BiomeId b)
        {
            switch (b)
            {
                case BiomeId.Desert: return "det_desert_brazier";
                case BiomeId.Arctic: return "det_snow_lantern";
                case BiomeId.Ocean:  return "det_coral_lamp";
                default:             return "det_forest_lantern";
            }
        }

        private static string GetFloraAKey(BiomeId b)
        {
            switch (b)
            {
                case BiomeId.Desert: return "det_desert_agave";
                case BiomeId.Arctic: return "det_ice_cluster";
                case BiomeId.Ocean:  return "det_starfish";
                default:             return "det_flower_tuft";
            }
        }

        private static string GetFloraBKey(BiomeId b)
        {
            switch (b)
            {
                case BiomeId.Desert: return "det_desert_urn";
                case BiomeId.Arctic: return "det_mini_snowman";
                case BiomeId.Ocean:  return "det_pearl_clam";
                default:             return "det_mushroom_cluster";
            }
        }

        private GameObject SpawnPrefab(string key, Vector3 pos, Vector3 scale, Quaternion rot, float outlineWidth = 0.012f, bool painterly = false, float unlitMix = 0f, Color? tint = null)
        {
            var loaded = ChibiAssetLoader.LoadPrefab(key, outlineWidth, painterly, unlitMix, tint);
            var go = new GameObject("Prefab_" + key);
            go.transform.SetParent(_worldRoot, false);
            go.transform.position = pos;
            go.transform.rotation = rot;
            go.transform.localScale = scale;
            if (loaded != null)
            {
                go.AddComponent<MeshFilter>().sharedMesh = loaded.mesh;
                go.AddComponent<MeshRenderer>().sharedMaterial = loaded.material;
            }
            return go;
        }

        private GameObject SpawnPrefab(string key, Vector3 pos, float uniformScale = 1f, float yawDeg = 0f, float outlineWidth = 0.012f, float unlitMix = 0f, Color? tint = null)
        {
            return SpawnPrefab(key, pos, Vector3.one * uniformScale, Quaternion.Euler(0f, yawDeg, 0f), outlineWidth, false, unlitMix, tint);
        }

        private void SpawnWindmill(Vector3 pos, float scale = 1.0f, float yawDeg = 0f)
        {
            var tower = SpawnPrefab("genshin_windmill_tower", pos, Vector3.one * scale, Quaternion.Euler(0f, yawDeg, 0f), 0.014f);
            var sails = SpawnPrefab("genshin_windmill_sails", Vector3.zero, Vector3.one, Quaternion.identity, 0.012f);
            sails.transform.SetParent(tower.transform, false);
            sails.transform.localPosition = new Vector3(0f, 3.85f, 1.32f);
            sails.AddComponent<SpinProp>().speedDeg = 28f;
        }

        public void BuildChapter(ChapterConfig cfg, out Vector3 girlSpawn, out Vector3 boySpawn)
        {
            if (_worldRoot != null) Destroy(_worldRoot.gameObject);
            _worldRoot = new GameObject("World_" + cfg.id).transform;
            _rng = new System.Random(cfg.id.GetHashCode() ^ 0x51A7B0D);
            TotalStars = 0;

            float gx = GameConfig.BaseGirlX;
            float bx = GameConfig.BaseBoyX;
            float z = 0f, y = 0f;

            var gTheme = GameConfig.Biomes[cfg.girlBiome];
            var bTheme = GameConfig.Biomes[cfg.boyBiome];
            var eTheme = GameConfig.Biomes[cfg.endBiome];

            // Starting Glade / Oasis Courtyards (Sculpted Genshin Islands + Waypoint Spire + Sculpted Lanterns & Flora!)
            AddStylizedPlatform(new Vector3(gx, 0f, 0f), new Vector3(11.0f, 2.4f, 9.2f), gTheme, false, true);
            AddStylizedPlatform(new Vector3(bx, 0f, 0f), new Vector3(11.0f, 2.4f, 9.2f), bTheme, false, true);
            DecorateStartingCourtyard(gx, 0f, 0f, gTheme, 1f);
            DecorateStartingCourtyard(bx, 0f, 0f, bTheme, -1f);
            SpawnCritter(new Vector3(gx + 2.6f, 0f, -1.6f), cfg.girlBiome);
            SpawnCritter(new Vector3(bx - 2.6f, 0f, -1.6f), cfg.boyBiome);
            girlSpawn = new Vector3(gx, 0.2f, 0f);
            boySpawn  = new Vector3(bx, 0.2f, 0f);

            int count = cfg.sectorOrder.Length;
            for (int s = 0; s < count; s++)
            {
                bool isReunion = (s == count - 1);
                string sid = $"{cfg.id}_s{s}";

                if (!isReunion)
                {
                    // 1. Winding S-Curve Blind Corner Bend + Towering Sightline-Blocking Cliff with Mondstadt Windmill / Waypoint!
                    float nextGx = GameConfig.BaseGirlX + cfg.girlCurve[s % cfg.girlCurve.Length];
                    float nextBx = GameConfig.BaseBoyX  + cfg.boyCurve[s % cfg.boyCurve.Length];
                    float bendElev = (s % 2 == 0) ? 1.5f : -1.0f;

                    BuildWindingCornerBend(gx, nextGx, y, z, gTheme, bendElev, s);
                    BuildWindingCornerBend(bx, nextBx, y, z, bTheme, bendElev, s);
                    gx = nextGx; bx = nextBx;
                    y += bendElev; z -= 16f;

                    float zStart = z, yStart = y;
                    string gLink = $"{sid}_gMain";
                    string bLink = $"{sid}_bMain";

                    // 2. Asymmetric Main Arena (Girl unlocks Boy's Auto-Cycling Lift; Boy unlocks Girl's Genshin Ruin Seal Gate!)
                    BuildMainSectorArena(gx, y, z, gTheme, true,  bLink, gLink, s + 1);
                    BuildMainSectorArena(bx, y, z, bTheme, false, gLink, bLink, s + 1);

                    z -= 56f; y += 2.0f;

                    // 3. Left & Right Branching Side Paths (Free Scenic Wing + Teammate-Gated Shortcut Vault!)
                    BuildBranchingSidePaths(gx, bx, zStart, yStart, z, y, gTheme, bTheme, sid, s + 1);

                    // 4. Natural Animated Biome Trap Floor beneath the winding gorge
                    AddTrapFloor(new Vector3(gx, yStart - 6.2f, (zStart + z) * 0.5f), new Vector3(66f, 0.5f, 80f), gTheme.trapColor);
                    AddTrapFloor(new Vector3(bx, yStart - 6.2f, (zStart + z) * 0.5f), new Vector3(66f, 0.5f, 80f), bTheme.trapColor);

                    if (s == count - 2)
                    {
                        // Grand Convergence Portals warping BOTH characters to x = 0!
                        Vector3 reunionArr = new Vector3(0f, y, z - 14f);
                        SpawnPortal(new Vector3(gx, y, z - 2f), reunionArr + Vector3.left * 4.5f, $"Girl entered Convergence Portal -> {eTheme.displayName} Temple!");
                        SpawnPortal(new Vector3(bx, y, z - 2f), reunionArr + Vector3.right * 4.5f, $"Boy entered Convergence Portal -> {eTheme.displayName} Temple!");
                    }
                }
                else
                {
                    // GRAND REUNION TEMPLE AT x = 0 (Both Characters Finally Together!)
                    float arrZ = z - 14f;
                    AddStylizedPlatform(new Vector3(0f, y, arrZ), new Vector3(18f, 2.8f, 14f), eTheme, false, true);
                    SpawnWorldProp(gTheme.treeAsset, new Vector3(-7.2f, y, arrZ + 4f), 1.35f);
                    SpawnWorldProp(bTheme.treeAsset, new Vector3( 7.2f, y, arrZ + 4f), 1.35f);
                    SpawnPrefab("genshin_waypoint", new Vector3(-5.8f, y, arrZ - 4.8f), 0.9f, 20f);
                    SpawnPrefab("genshin_waypoint", new Vector3( 5.8f, y, arrZ - 4.8f), 0.9f, -20f);
                    SpawnCritter(new Vector3(-4.5f, y, arrZ + 3f), cfg.girlBiome);
                    SpawnCritter(new Vector3( 4.5f, y, arrZ + 3f), cfg.boyBiome);

                    // Grand Stairway UP to the Dual Summit Plaza
                    for (int st = 0; st < 5; st++)
                        AddStylizedPlatform(new Vector3(0f, y + st * 0.65f, arrZ - 9f - st * 3.2f), new Vector3(11f, 1.4f, 3.6f), eTheme, false, false);

                    float sumY = y + 3.25f;
                    float sumZ = arrZ - 29f;
                    AddStylizedPlatform(new Vector3(0f, sumY, sumZ), new Vector3(16f, 2.8f, 12f), eTheme, false, true);
                    // Grand Dual Summit Goal Arch with billowing silk ribbons & cloud bases!
                    SpawnPrefab("goal_pad_arch", new Vector3(0f, sumY, sumZ - 1.2f), 1.05f, 0f, 0.015f);
                    AddPlatform(new Vector3(-1.8f, sumY + 0.1f, sumZ), new Vector3(2.2f, 0.2f, 2.2f), GameConfig.GetLinkColor(LinkColor.Pink), false);
                    AddPlatform(new Vector3( 1.8f, sumY + 0.1f, sumZ), new Vector3(2.2f, 0.2f, 2.2f), GameConfig.GetLinkColor(LinkColor.Blue), false);
                    AddTrapFloor(new Vector3(0f, y - 6.5f, arrZ - 14f), new Vector3(58f, 0.5f, 62f), eTheme.trapColor);
                    GoalPosition = new Vector3(0f, sumY, sumZ);
                }
            }

            // Build lush Skybound Backdrop: sculpted distant floating islands, sky waterfalls, sculpted cloud sea & ambient particles!
            BuildSkyboundBackdrop(GameConfig.BaseGirlX, gTheme, z);
            BuildSkyboundBackdrop(GameConfig.BaseBoyX,  bTheme, z);
            BuildSkyboundBackdrop(0f,                   eTheme, z - 20f);
            SpawnBiomeAtmosphere(new Vector3(GameConfig.BaseGirlX, 5f, -35f), gTheme);
            SpawnBiomeAtmosphere(new Vector3(GameConfig.BaseBoyX,  5f, -35f), bTheme);
        }

        private void DecorateStartingCourtyard(float cx, float y, float z, BiomeTheme theme, float sideSign)
        {
            // Sculpted Cherry Blossom / Biome Landmark on far-left corner
            SpawnWorldProp(theme.treeAsset, new Vector3(cx + sideSign * 4.3f, y, z + 2.8f), 1.05f);
            // Iconic Genshin Teleport Waypoint Spire on the opposite corner!
            SpawnPrefab("genshin_waypoint", new Vector3(cx - sideSign * 4.2f, y, z + 2.6f), 0.78f, sideSign * -25f, 0.012f);
            // Sculpted Biome Lanterns flanking the forward vista
            SpawnPrefab(GetLanternPrefabKey(theme.id), new Vector3(cx - sideSign * 4.2f, y, z - 3.4f), 1.35f, 15f, 0.010f);
            SpawnPrefab(GetLanternPrefabKey(theme.id), new Vector3(cx + sideSign * 4.2f, y, z - 3.4f), 1.35f, -15f, 0.010f);
            // Sculpted Mushroom / Desert Urn / Snowman / Clam clusters + Flower Tufts
            SpawnPrefab(GetFloraBKey(theme.id), new Vector3(cx + sideSign * 3.4f, y, z + 0.5f), 1.35f, 20f, 0.010f);
            SpawnPrefab(GetFloraAKey(theme.id), new Vector3(cx - sideSign * 3.2f, y, z - 1.5f), 1.45f, 45f, 0.008f);
            SpawnPrefab(GetFloraAKey(theme.id), new Vector3(cx + sideSign * 2.5f, y, z - 3.2f), 1.35f, 110f, 0.008f);
            SpawnPrefab(GetFloraBKey(theme.id), new Vector3(cx - sideSign * 3.8f, y, z + 0.2f), 1.15f, -35f, 0.010f);
        }

        private void BuildWindingCornerBend(float oldX, float newX, float y0, float z0, BiomeTheme theme, float bendElev, int sectorIdx)
        {
            float dx = newX - oldX;
            float dir = dx >= 0f ? 1f : -1f;

            // Multi-tiered sculpted Genshin Cliff Buttress (blocking straight-ahead sightline while framing the Mondstadt Windmill sails in the sky!)
            AddStylizedPlatform(new Vector3(oldX, y0 + 3.4f, z0 - 9.8f), new Vector3(11.8f, 9.6f, 5.8f), theme, true, true);
            AddStylizedPlatform(new Vector3(oldX - dir * 6.0f, y0 + 2.2f, z0 - 9.2f), new Vector3(5.6f, 6.8f, 4.8f), theme, true, true);

            // Iconic Landmark crowning the Sightline Cliff: Mondstadt Windmill (with spinning sails!) on Forest/even sectors, Genshin Ruin Arch on others!
            if (theme.id == BiomeId.Forest || sectorIdx % 2 == 0)
            {
                SpawnWindmill(new Vector3(oldX + dir * 1.4f, y0 + 3.4f, z0 - 9.8f), 0.78f, 180f - dir * 18f);
                SpawnWorldProp(theme.treeAsset, new Vector3(oldX - dir * 3.6f, y0 + 3.4f, z0 - 9.5f), 1.2f);
            }
            else
            {
                SpawnPrefab("genshin_ruin_arch", new Vector3(oldX, y0 + 3.4f, z0 - 9.8f), 1.05f, 0f, 0.014f);
                SpawnWorldProp(theme.treeAsset, new Vector3(oldX - dir * 3.8f, y0 + 3.4f, z0 - 9.6f), 1.2f);
            }
            SpawnWorldProp(theme.treeAsset, new Vector3(oldX - dir * 6.0f, y0 + 2.2f, z0 - 9.0f), 1.05f);

            int steps = Mathf.Max(3, Mathf.CeilToInt(Mathf.Abs(dx) / 6.2f));
            for (int i = 0; i <= steps; i++)
            {
                float t = i / (float)steps;
                float px = oldX + dx * t;
                float py = y0 + bendElev * t;
                float pz = z0 - 2.6f - Mathf.Sin(t * Mathf.PI) * 3.4f - t * 6.8f;
                AddStylizedPlatform(new Vector3(px, py, pz), new Vector3(7.4f, 2.0f, 6.4f), theme, false, true);
                if (i == steps / 2)
                {
                    SpawnStar(new Vector3(px, py + 1.4f, pz));
                    SpawnPrefab(GetLanternPrefabKey(theme.id), new Vector3(px + dir * 2.9f, py, pz + 2.2f), 1.3f, 0f, 0.010f);
                }
            }
            AddStylizedPlatform(new Vector3(newX, y0 + bendElev, z0 - 16f), new Vector3(9.6f, 2.2f, 7.8f), theme, false, true);
        }

        private void BuildMainSectorArena(float cx, float y, float z, BiomeTheme theme, bool isGirl, string grantsLink, string needsLink, int secNum)
        {
            // Terraced descent into puzzle arena
            AddStylizedPlatform(new Vector3(cx, y - 0.8f, z - 6.5f),  new Vector3(7.2f, 1.8f, 5.4f), theme, false, false);
            AddStylizedPlatform(new Vector3(cx, y - 1.8f, z - 16.5f), new Vector3(13.2f, 2.4f, 13.2f), theme, false, true);
            SpawnPrefab(GetLanternPrefabKey(theme.id), new Vector3(cx - 5.4f, y - 1.8f, z - 11.2f), 1.35f, 0f, 0.010f);
            SpawnPrefab(GetLanternPrefabKey(theme.id), new Vector3(cx + 5.4f, y - 1.8f, z - 11.2f), 1.35f, 0f, 0.010f);
            SpawnBumper(new Vector3(cx, y - 1.8f, z - 16.5f), theme);
            SpawnStar(new Vector3(cx - 2.6f, y - 0.4f, z - 14f));
            SpawnStar(new Vector3(cx + 2.6f, y - 0.4f, z - 14f));

            if (isGirl)
            {
                // Girl's Sculpted Crystal Lever powers Boy's Auto-Cycling Pink Co-op Lift!
                SpawnLever(new Vector3(cx, y - 1.8f, z - 19f), grantsLink, LinkColor.Pink, $"S{secNum}: Girl powered Boy's Pink Co-op Lift!");
                // Sculpted Wood Bridge + Genshin Ruin Seal Arch unlocked by Boy!
                AddWoodBridge(new Vector3(cx, y - 1.8f, z - 28f), new Vector3(5.4f, 0.6f, 10f));
                SpawnGate(new Vector3(cx, y - 1.8f, z - 29.5f), 5.6f, needsLink, LinkColor.Blue, false);
                SpawnBouncePad(new Vector3(cx, y - 1.8f, z - 36f), 14.5f);
            }
            else
            {
                // Boy escorts Sculpted Magnetic Orb into Socket to open Girl's Ruin Seal Gate!
                SpawnMagneticOrb(new Vector3(cx - 3.2f, y - 0.7f, z - 14.5f), new Vector3(cx + 3.2f, y - 1.8f, z - 19.5f), grantsLink, LinkColor.Blue, $"S{secNum}: Boy docked the Magnetic Orb & opened Girl's Gate!");
                // Sculpted Wood Bridge + Auto-Cycling Pink Co-op Lift!
                AddWoodBridge(new Vector3(cx, y - 1.8f, z - 28f), new Vector3(5.4f, 0.6f, 10f));
                SpawnCoopLift(new Vector3(cx, y - 1.8f, z - 36f), needsLink, LinkColor.Pink, 3.8f);
            }

            // Upper Plateau & Exit Courtyard
            AddStylizedPlatform(new Vector3(cx, y + 2.0f, z - 46f), new Vector3(11.0f, 2.4f, 10.0f), theme, false, true);
            SpawnWorldProp(theme.treeAsset, new Vector3(cx + (isGirl ? -4.4f : 4.4f), y + 2.0f, z - 49.5f), 1.15f);
            AddStylizedPlatform(new Vector3(cx, y + 2.0f, z - 56f), new Vector3(9.4f, 2.2f, 7.6f), theme, false, true);
        }

        private void BuildBranchingSidePaths(float gx, float bx, float z0, float y0, float z1, float y1, BiomeTheme gTheme, BiomeTheme bTheme, string sid, int secNum)
        {
            float midZ = (z0 + z1) * 0.5f;
            float midY = (y0 + y1) * 0.5f;
            string gSide = $"{sid}_side_g";
            string bSide = $"{sid}_side_b";

            var specs = new[]
            {
                (cx: gx, theme: gTheme, isGirl: true,  myLink: gSide, needLink: bSide, myCol: LinkColor.Pink, needCol: LinkColor.Blue),
                (cx: bx, theme: bTheme, isGirl: false, myLink: bSide, needLink: gSide, myCol: LinkColor.Blue, needCol: LinkColor.Pink),
            };

            foreach (var sp in specs)
            {
                // Left Wing: Free Exploration Parkour + Side-Path Partner Lever + Impassable Outer Biome Wall/Trees
                float lx = sp.cx - 12.2f;
                AddWoodBridge(new Vector3(sp.cx - 7.5f, y0, z0 - 1.2f), new Vector3(6.2f, 0.55f, 3.6f));
                AddStylizedPlatform(new Vector3(lx, y0, z0 - 8f), new Vector3(6.4f, 2.0f, 13f), sp.theme, false, true);
                AddStylizedPlatform(new Vector3(lx, midY + 1.2f, midZ), new Vector3(6.8f, 2.2f, 22f), sp.theme, false, true);
                SpawnBouncePad(new Vector3(lx, y0, z0 - 12f), 12.5f);
                SpawnLever(new Vector3(lx, midY + 1.2f, midZ), sp.myLink, sp.myCol, $"S{secNum}: Unlocked partner's Side Shortcut Vault!");
                SpawnStar(new Vector3(lx, midY + 2.6f, midZ + 4f));
                SpawnStar(new Vector3(lx, midY + 2.6f, midZ - 4f));
                // Impassable outer biome cliff & trees
                AddStylizedPlatform(new Vector3(lx - 3.3f, midY + 3.0f, midZ), new Vector3(1.6f, 4.2f, 14f), sp.theme, true, false);
                SpawnWorldProp(sp.theme.treeAsset, new Vector3(lx - 3.2f, midY + 3.0f, midZ + 4.5f), 1.15f);
                AddStylizedPlatform(new Vector3(lx, y1, z1 + 8f), new Vector3(6.2f, 2.0f, 13f), sp.theme, false, false);
                AddWoodBridge(new Vector3(sp.cx - 7.5f, y1, z1 + 1.2f), new Vector3(6.2f, 0.55f, 3.6f));

                // Right Wing: Teammate-Gated Co-op Shortcut Vault (flanked by impassable cliffs!)
                float rx = sp.cx + 12.2f;
                AddWoodBridge(new Vector3(sp.cx + 7.5f, y0, z0 - 1.2f), new Vector3(6.2f, 0.55f, 3.6f));
                AddStylizedPlatform(new Vector3(rx, y0, z0 - 8f), new Vector3(6.6f, 2.0f, 13f), sp.theme, false, true);
                SpawnGate(new Vector3(rx, y0, z0 - 11.5f), 5.2f, sp.needLink, sp.needCol, true);
                AddStylizedPlatform(new Vector3(rx - 3.1f, y0 + 2.0f, z0 - 11.5f), new Vector3(1.3f, 4.0f, 1.8f), sp.theme, true, false);
                AddStylizedPlatform(new Vector3(rx + 3.1f, y0 + 2.0f, z0 - 11.5f), new Vector3(1.3f, 4.0f, 1.8f), sp.theme, true, false);
                AddStylizedPlatform(new Vector3(rx, midY + 0.8f, midZ), new Vector3(7.0f, 2.2f, 22f), sp.theme, false, true);
                SpawnStar(new Vector3(rx - 1.5f, midY + 2.2f, midZ + 3f));
                SpawnStar(new Vector3(rx + 1.5f, midY + 2.2f, midZ + 3f));
                SpawnStar(new Vector3(rx - 1.5f, midY + 2.2f, midZ - 3f));
                SpawnStar(new Vector3(rx + 1.5f, midY + 2.2f, midZ - 3f));
                AddStylizedPlatform(new Vector3(rx, y1, z1 + 8f), new Vector3(6.2f, 2.0f, 13f), sp.theme, false, false);
                AddWoodBridge(new Vector3(sp.cx + 7.5f, y1, z1 + 1.2f), new Vector3(6.2f, 0.55f, 3.6f));
            }
        }

        private GameObject AddStylizedPlatform(Vector3 topCenter, Vector3 size, BiomeTheme theme, bool isCliff, bool decorateRim)
        {
            string prefabKey = isCliff ? GetCliffPrefabKey(theme.id) : GetIslandPrefabKey(theme.id);
            var loaded = ChibiAssetLoader.LoadPrefab(prefabKey, 0f, false, 0f);

            var go = new GameObject(isCliff ? "Cliff_" + theme.id : "Island_" + theme.id);
            go.transform.SetParent(_worldRoot, false);
            go.transform.position = topCenter;
            go.transform.localScale = size;

            if (loaded != null)
            {
                go.AddComponent<MeshFilter>().sharedMesh = loaded.mesh;
                go.AddComponent<MeshRenderer>().sharedMaterial = loaded.material;
            }
            else
            {
                var prim = GameObject.CreatePrimitive(PrimitiveType.Cube);
                Destroy(prim.GetComponent<Collider>());
                prim.transform.SetParent(go.transform, false);
                prim.transform.localPosition = new Vector3(0f, -0.5f, 0f);
                prim.GetComponent<Renderer>().sharedMaterial = GetCachedMat($"terr_{theme.id}", () =>
                    ChibiAssetLoader.CreateTerrainMaterial(theme.groundColor, theme.cliffColor, true, 0f));
            }

            // 1:1 BoxCollider matching the sculpted top surface (y in [-1, 0] in local space!)
            var col = go.AddComponent<BoxCollider>();
            col.center = new Vector3(0f, -0.5f, 0f);
            col.size   = Vector3.one;

            // Sprinkle sculpted biome flora (flower tufts, mushroom clusters, desert agave/urns, ice crystals, starfish) along rim
            if (decorateRim && size.x >= 5.5f && size.z >= 5.5f)
            {
                DecoratePlatformRim(topCenter, size, theme, isCliff);
            }

            return go;
        }

        private void AddWoodBridge(Vector3 topCenter, Vector3 size)
        {
            var loaded = ChibiAssetLoader.LoadPrefab("wood_bridge", 0.008f, false, 0f);
            var go = new GameObject("WoodBridge");
            go.transform.SetParent(_worldRoot, false);
            go.transform.position = topCenter;
            go.transform.localScale = size;
            if (loaded != null)
            {
                go.AddComponent<MeshFilter>().sharedMesh = loaded.mesh;
                go.AddComponent<MeshRenderer>().sharedMaterial = loaded.material;
            }
            var col = go.AddComponent<BoxCollider>();
            col.center = new Vector3(0f, -0.15f, 0f);
            col.size   = new Vector3(1f, 0.45f, 1f);
        }

        private void DecoratePlatformRim(Vector3 topCenter, Vector3 size, BiomeTheme theme, bool isCliff)
        {
            float hx = size.x * 0.5f - 0.75f;
            float hz = size.z * 0.5f - 0.75f;
            int count = isCliff ? 3 : Mathf.Clamp(Mathf.RoundToInt((size.x + size.z) * 0.22f), 3, 7);
            string floraA = GetFloraAKey(theme.id);
            string floraB = GetFloraBKey(theme.id);

            for (int i = 0; i < count; i++)
            {
                bool sideEdge = (i % 2 == 0);
                float sx = sideEdge ? ((i % 4 == 0 ? 1f : -1f) * hx) : Mathf.Lerp(-hx, hx, (float)_rng.NextDouble());
                float sz = sideEdge ? Mathf.Lerp(-hz, hz, (float)_rng.NextDouble()) : ((i % 4 == 1 ? 1f : -1f) * hz);
                Vector3 p = new Vector3(topCenter.x + sx, topCenter.y, topCenter.z + sz);

                string key = (i % 3 == 0) ? floraB : floraA;
                float sc = 1.15f + (float)_rng.NextDouble() * 0.45f;
                SpawnPrefab(key, p, sc, (float)_rng.NextDouble() * 360f, 0.008f);
            }
        }

        private void BuildSkyboundBackdrop(float realmX, BiomeTheme theme, float endZ)
        {
            var waterfallMat = GetCachedMat("sky_waterfall", () =>
                ChibiAssetLoader.CreateWaterMaterial(new Color(0.54f, 0.88f, 1.00f)));
            string islandKey = GetIslandPrefabKey(theme.id);

            // 1. Distant Sculpted Floating Sky Islands ringing the horizon (with mini trees, windmills & sky waterfalls!)
            int islandCount = 14;
            for (int i = 0; i < islandCount; i++)
            {
                float side = (i % 2 == 0) ? -1f : 1f;
                float distX = side * (36f + (float)_rng.NextDouble() * 44f);
                float posZ  = 24f - i * 24f + ((float)_rng.NextDouble() - 0.5f) * 14f;
                float posY  = 1f + (float)_rng.NextDouble() * 18f;
                float w     = 11f + (float)_rng.NextDouble() * 14f;
                float d     = 9f + (float)_rng.NextDouble() * 11f;
                float h     = 5.0f + (float)_rng.NextDouble() * 5.0f;

                Vector3 topPos = new Vector3(realmX + distX, posY, posZ);
                SpawnPrefab(islandKey, topPos, new Vector3(w, h, d), Quaternion.Euler(0f, (float)_rng.NextDouble() * 360f, 0f), 0f);

                if (i % 4 == 0 && theme.id == BiomeId.Forest)
                    SpawnWindmill(topPos, 1.15f, (float)_rng.NextDouble() * 360f);
                else if (i % 2 == 0)
                    SpawnWorldProp(theme.treeAsset, topPos, 1.45f);

                // Cascading sky-waterfall ribbon on high floating islands!
                if (i % 3 == 0 && posY > 4f)
                {
                    var fall = GameObject.CreatePrimitive(PrimitiveType.Cylinder);
                    Destroy(fall.GetComponent<Collider>());
                    fall.name = "SkyWaterfall";
                    fall.transform.SetParent(_worldRoot, false);
                    fall.transform.position = topPos + new Vector3(-side * (w * 0.36f), -10f, 0f);
                    fall.transform.localScale = new Vector3(1.4f, 11f, 0.45f);
                    fall.GetComponent<Renderer>().sharedMaterial = waterfallMat;
                }
            }

            // 2. Sculpted Cel-Shaded Cloud Sea FAR BELOW the canyon floor (y = -15 to -23, never intersecting gameplay!)
            for (int c = 0; c < 18; c++)
            {
                float cx = realmX + ((float)_rng.NextDouble() - 0.5f) * 110f;
                float cz = 18f - c * 18f + ((float)_rng.NextDouble() - 0.5f) * 14f;
                float cy = -15.5f - (float)_rng.NextDouble() * 7.5f;
                float sc = 3.2f + (float)_rng.NextDouble() * 2.8f;
                SpawnPrefab("cloud", new Vector3(cx, cy, cz), sc, (float)_rng.NextDouble() * 360f, 0f, 0.25f);
            }
        }

        private void SpawnBiomeAtmosphere(Vector3 center, BiomeTheme theme)
        {
            var psGo = new GameObject("Atmosphere_" + theme.id);
            psGo.transform.SetParent(_worldRoot, false);
            psGo.transform.position = center;

            var ps = psGo.AddComponent<ParticleSystem>();
            var main = ps.main;
            main.loop = true;
            main.startLifetime = 8.5f;
            main.startSpeed = theme.id == BiomeId.Desert ? 2.4f : 0.75f;
            main.startSize = theme.id == BiomeId.Forest ? 0.24f : 0.18f;
            main.maxParticles = 140;
            main.simulationSpace = ParticleSystemSimulationSpace.World;
            main.gravityModifier = theme.id == BiomeId.Ocean ? -0.06f : 0.04f;
            main.startColor = theme.id == BiomeId.Forest ? new Color(1.00f, 0.74f, 0.86f, 0.92f)
                            : theme.id == BiomeId.Desert ? new Color(1.00f, 0.88f, 0.58f, 0.80f)
                            : theme.id == BiomeId.Arctic ? new Color(0.92f, 0.98f, 1.00f, 0.92f)
                            : new Color(0.66f, 0.96f, 1.00f, 0.82f);

            var emission = ps.emission;
            emission.rateOverTime = 16f;

            var shape = ps.shape;
            shape.shapeType = ParticleSystemShapeType.Box;
            shape.scale = new Vector3(48f, 14f, 95f);

            var rend = psGo.GetComponent<ParticleSystemRenderer>();
            rend.sharedMaterial = GetCachedMat($"mote_{theme.id}", () =>
                ChibiAssetLoader.CreateTerrainMaterial(main.startColor.color, main.startColor.color, false, 0f, 0.95f));
            ps.Play();
        }

        private GameObject AddPlatform(Vector3 topCenter, Vector3 size, Color col, bool painterly)
        {
            var go = GameObject.CreatePrimitive(PrimitiveType.Cube);
            go.transform.SetParent(_worldRoot, false);
            go.transform.position = topCenter - Vector3.up * (size.y * 0.5f);
            go.transform.localScale = size;
            go.GetComponent<Renderer>().material = ChibiAssetLoader.CreateTerrainMaterial(col, painterly, 0f);
            return go;
        }

        private void AddTrapFloor(Vector3 pos, Vector3 size, Color col)
        {
            var go = GameObject.CreatePrimitive(PrimitiveType.Cube);
            go.name = "TrapFloor";
            go.transform.SetParent(_worldRoot, false);
            go.transform.position = pos - Vector3.up * (size.y * 0.5f);
            go.transform.localScale = size;
            go.GetComponent<Renderer>().sharedMaterial = GetCachedMat($"water_{col}", () =>
                ChibiAssetLoader.CreateWaterMaterial(col));
        }

        private void SpawnWorldProp(string assetKey, Vector3 pos, float scale)
        {
            var loaded = ChibiAssetLoader.LoadWorldProp(assetKey);
            var go = new GameObject("Prop_" + assetKey);
            go.transform.SetParent(_worldRoot, false);
            go.transform.position = pos;
            if (loaded != null)
            {
                go.AddComponent<MeshFilter>().sharedMesh = loaded.mesh;
                go.AddComponent<MeshRenderer>().sharedMaterial = loaded.material;
                go.transform.localScale = Vector3.one * (loaded.worldH * scale);
            }
            else
            {
                var prim = GameObject.CreatePrimitive(PrimitiveType.Cylinder);
                Destroy(prim.GetComponent<Collider>());
                prim.transform.SetParent(go.transform, false);
                prim.transform.localScale = new Vector3(1.2f, 2.2f, 1.2f) * scale;
            }
        }

        private void SpawnCritter(Vector3 pos, BiomeId biome)
        {
            var theme = GameConfig.Biomes[biome];
            var loaded = ChibiAssetLoader.LoadWorldProp(theme.animalAsset);
            var go = new GameObject("Critter_" + biome);
            go.transform.SetParent(_worldRoot, false);
            go.transform.position = pos;
            if (loaded != null)
            {
                go.AddComponent<MeshFilter>().sharedMesh = loaded.mesh;
                go.AddComponent<MeshRenderer>().sharedMaterial = loaded.material;
                go.transform.localScale = Vector3.one * loaded.worldH;
            }
            else
            {
                var prim = GameObject.CreatePrimitive(PrimitiveType.Sphere);
                Destroy(prim.GetComponent<Collider>());
                prim.transform.SetParent(go.transform, false);
                prim.transform.localPosition = Vector3.up * 0.5f;
            }
            var cr = go.AddComponent<InteractiveCritter>();
            cr.biome = biome;
        }

        private void SpawnBumper(Vector3 pos, BiomeTheme theme)
        {
            var loaded = ChibiAssetLoader.LoadWorldProp(theme.obstacleAsset);
            var go = new GameObject("Bumper_" + theme.id);
            go.transform.SetParent(_worldRoot, false);
            go.transform.position = pos;
            if (loaded != null)
            {
                go.AddComponent<MeshFilter>().sharedMesh = loaded.mesh;
                go.AddComponent<MeshRenderer>().sharedMaterial = loaded.material;
                go.transform.localScale = Vector3.one * loaded.worldH;
            }
            else
            {
                var prim = GameObject.CreatePrimitive(PrimitiveType.Sphere);
                Destroy(prim.GetComponent<Collider>());
                prim.transform.SetParent(go.transform, false);
                prim.transform.localPosition = Vector3.up * 0.6f;
            }
            go.AddComponent<HazardBumper>();
        }

        private void SpawnGate(Vector3 pos, float width, string linkId, LinkColor col, bool isSide)
        {
            // Exact-replica Genshin Ruin Seal Arch + Flanking Bollards!
            var go = SpawnPrefab("ruin_seal_gate", pos, new Vector3(width, 3.8f, 1.05f), Quaternion.identity, 0.014f, false, 0.12f, Color.Lerp(Color.white, GameConfig.GetLinkColor(col), 0.35f));
            go.name = "CoopGate";
            var box = go.AddComponent<BoxCollider>();
            box.center = new Vector3(0f, 0.5f, 0f);
            box.size   = new Vector3(1f, 1f, 0.6f);

            // Flanking Ruin Seal Bollards
            SpawnPrefab("ruin_seal_bollard", pos + new Vector3(-width * 0.56f, 0f, 0.4f), 1.45f, 0f, 0.012f);
            SpawnPrefab("ruin_seal_bollard", pos + new Vector3( width * 0.56f, 0f, 0.4f), 1.45f, 0f, 0.012f);

            var gate = go.AddComponent<CoopGate>();
            gate.linkId = linkId;
            gate.color = col;
            gate.isSideGate = isSide;
            gate.marker = TeammateMarkVisual.Create(go.transform, new Vector3(0f, 1.25f, 0f), col);
        }

        private void SpawnCoopLift(Vector3 pos, string linkId, LinkColor col, float liftH)
        {
            var go = SpawnPrefab("coop_lift", pos, new Vector3(5.6f, 1.2f, 5.6f), Quaternion.identity, 0.010f, false, 0.12f, Color.Lerp(Color.white, GameConfig.GetLinkColor(col), 0.45f));
            go.name = "CoopLift";
            var box = go.AddComponent<BoxCollider>();
            box.center = new Vector3(0f, -0.25f, 0f);
            box.size   = new Vector3(1f, 0.5f, 1f);
            var lift = go.AddComponent<CoopLift>();
            lift.linkId = linkId;
            lift.color = col;
            lift.liftHeight = liftH;
            lift.marker = TeammateMarkVisual.Create(go.transform, new Vector3(0f, 2.8f, 0f), col);
        }

        private void SpawnLever(Vector3 pos, string linkId, LinkColor col, string msg)
        {
            var go = SpawnPrefab("coop_lever", pos, 1.15f, 0f, 0.012f, 0.25f, Color.Lerp(Color.white, GameConfig.GetLinkColor(col), 0.35f));
            go.name = "CrystalLever";
            var lv = go.AddComponent<CrystalLever>();
            lv.linkId = linkId;
            lv.color = col;
            lv.unlockMessage = msg;
        }

        private void SpawnMagneticOrb(Vector3 orbPos, Vector3 sockPos, string linkId, LinkColor col, string msg)
        {
            SpawnPrefab("orb_socket", sockPos, 1.15f, 0f, 0.012f, 0.15f, Color.Lerp(Color.white, GameConfig.GetLinkColor(col), 0.35f));

            var orb = SpawnPrefab("energy_orb", orbPos, 0.95f, 0f, 0.012f, 0.45f, Color.Lerp(Color.white, GameConfig.GetLinkColor(col), 0.45f));
            var mo = orb.AddComponent<MagneticOrb>();
            mo.linkId = linkId;
            mo.color = col;
            mo.socketPos = sockPos;
            mo.unlockMessage = msg;
        }

        private void SpawnBouncePad(Vector3 pos, float launchVel)
        {
            // Scalloped rose-pink spring mushroom Bounce Pad!
            var go = SpawnPrefab("bounce_pad", pos, 1.25f, 0f, 0.014f, 0.08f);
            go.name = "BouncePad";
            var bp = go.AddComponent<BouncePad>();
            bp.launchVelocity = launchVel;
        }

        private void SpawnStar(Vector3 pos)
        {
            // Sculpted 5-point 3D Golden Star!
            var go = SpawnPrefab("star", pos, 1.25f, 0f, 0.012f, 0.65f);
            go.name = "CollectibleStar";
            go.AddComponent<CollectibleStar>();
            TotalStars++;
        }

        private void SpawnPortal(Vector3 pos, Vector3 dest, string msg)
        {
            // Sculpted Curved 3-step Semicircular Stairs + Starry Vortex Warp Portal!
            var go = SpawnPrefab("warp_portal", pos, 1.25f, 0f, 0.014f, 0.25f);
            go.name = "WarpPortal";
            var wp = go.AddComponent<WarpPortal>();
            wp.destination = dest;
            wp.message = msg;
        }
    }
}
