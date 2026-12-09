using UnityEngine;

namespace ChibiSkybound
{
    /// <summary>
    /// Builds each chapter's It Takes Two-style winding S-curve adventure map:
    /// - Blind 90-degree corner bends with towering sightline-blocking cliffs & giant sculpted landmarks
    /// - Left (Free Scenic) & Right (Teammate-Gated Shortcut Vault) branching side paths
    /// - Floating 3D Teammate-Help Medallions (Pink=Girl, Blue=Boy, Gold=Sync)
    /// - Auto-cycling Co-op Lifts, Magnetic Orbs, Pettable Biome Animals, and the Grand Reunion Summit!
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

            // Starting Glade / Oasis Courtyards (with cozy lanterns, framing trees, wildflowers & stepping stones!)
            AddStylizedPlatform(new Vector3(gx, 0f, 0f), new Vector3(10.6f, 1.4f, 8.8f), gTheme, false, true);
            AddStylizedPlatform(new Vector3(bx, 0f, 0f), new Vector3(10.6f, 1.4f, 8.8f), bTheme, false, true);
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
                    // 1. Winding S-Curve Blind Corner Bend + Towering Sightline-Blocking Cliff!
                    float nextGx = GameConfig.BaseGirlX + cfg.girlCurve[s % cfg.girlCurve.Length];
                    float nextBx = GameConfig.BaseBoyX  + cfg.boyCurve[s % cfg.boyCurve.Length];
                    float bendElev = (s % 2 == 0) ? 1.5f : -1.0f;

                    BuildWindingCornerBend(gx, nextGx, y, z, gTheme, bendElev);
                    BuildWindingCornerBend(bx, nextBx, y, z, bTheme, bendElev);
                    gx = nextGx; bx = nextBx;
                    y += bendElev; z -= 16f;

                    float zStart = z, yStart = y;
                    string gLink = $"{sid}_gMain";
                    string bLink = $"{sid}_bMain";

                    // 2. Asymmetric Main Arena (Girl unlocks Boy's Auto-Cycling Lift; Boy unlocks Girl's Gate!)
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
                    AddStylizedPlatform(new Vector3(0f, y, arrZ), new Vector3(18f, 1.6f, 14f), eTheme, false, true);
                    SpawnWorldProp(gTheme.treeAsset, new Vector3(-7.2f, y, arrZ + 4f), 1.35f);
                    SpawnWorldProp(bTheme.treeAsset, new Vector3( 7.2f, y, arrZ + 4f), 1.35f);
                    SpawnLanternPost(new Vector3(-5.0f, y, arrZ - 5.5f), eTheme);
                    SpawnLanternPost(new Vector3( 5.0f, y, arrZ - 5.5f), eTheme);
                    SpawnCritter(new Vector3(-4.5f, y, arrZ + 3f), cfg.girlBiome);
                    SpawnCritter(new Vector3( 4.5f, y, arrZ + 3f), cfg.boyBiome);

                    // Grand Stairway UP to the Dual Summit Plaza
                    for (int st = 0; st < 5; st++)
                        AddStylizedPlatform(new Vector3(0f, y + st * 0.65f, arrZ - 9f - st * 3.2f), new Vector3(11f, 0.9f, 3.6f), eTheme, false, false);

                    float sumY = y + 3.25f;
                    float sumZ = arrZ - 29f;
                    AddStylizedPlatform(new Vector3(0f, sumY, sumZ), new Vector3(16f, 1.8f, 12f), eTheme, false, true);
                    AddPlatform(new Vector3(-1.8f, sumY + 0.1f, sumZ), new Vector3(2.2f, 0.2f, 2.2f), GameConfig.GetLinkColor(LinkColor.Pink), false);
                    AddPlatform(new Vector3( 1.8f, sumY + 0.1f, sumZ), new Vector3(2.2f, 0.2f, 2.2f), GameConfig.GetLinkColor(LinkColor.Blue), false);
                    AddTrapFloor(new Vector3(0f, y - 6.5f, arrZ - 14f), new Vector3(58f, 0.5f, 62f), eTheme.trapColor);
                    GoalPosition = new Vector3(0f, sumY, sumZ);
                }
            }

            // Build lush Skybound Backdrop: distant parallax floating islands, waterfalls, low cloud sea & ambient particles!
            BuildSkyboundBackdrop(GameConfig.BaseGirlX, gTheme, z);
            BuildSkyboundBackdrop(GameConfig.BaseBoyX,  bTheme, z);
            BuildSkyboundBackdrop(0f,                   eTheme, z - 20f);
            SpawnBiomeAtmosphere(new Vector3(GameConfig.BaseGirlX, 5f, -35f), gTheme);
            SpawnBiomeAtmosphere(new Vector3(GameConfig.BaseBoyX,  5f, -35f), bTheme);
        }

        private void DecorateStartingCourtyard(float cx, float y, float z, BiomeTheme theme, float sideSign)
        {
            // Framing landmark tree tucked cleanly on the far back-side corner
            SpawnWorldProp(theme.treeAsset, new Vector3(cx + sideSign * 4.2f, y, z + 2.8f), 1.05f);
            // Cozy glowing lantern posts welcoming the player and guiding them toward the winding bend
            SpawnLanternPost(new Vector3(cx - sideSign * 4.2f, y, z - 3.2f), theme);
            SpawnLanternPost(new Vector3(cx + sideSign * 4.2f, y, z - 3.2f), theme);
            // Wooden fence / stone railing segment along the safe back edge
            SpawnFenceSegment(new Vector3(cx - 2.2f, y, z + 3.9f), new Vector3(cx + 2.2f, y, z + 3.9f), theme);
            // Stylized boulders & flower clusters framing the corners
            SpawnBoulderCluster(new Vector3(cx - sideSign * 4.4f, y, z + 3.1f), theme, 0.85f);
            SpawnFlowerPatch(new Vector3(cx + sideSign * 3.2f, y, z + 0.6f), theme, 5);
            SpawnFlowerPatch(new Vector3(cx - sideSign * 3.3f, y, z - 1.2f), theme, 4);
        }

        private void BuildWindingCornerBend(float oldX, float newX, float y0, float z0, BiomeTheme theme, float bendElev)
        {
            float dx = newX - oldX;
            float dir = dx >= 0f ? 1f : -1f;

            // Multi-tiered natural Sightline-Blocking Cliff Buttress (lush grassy cap + stepped rock shoulder!)
            AddStylizedPlatform(new Vector3(oldX, y0 + 5.2f, z0 - 9.6f), new Vector3(11.4f, 11.2f, 5.4f), theme, true, true);
            AddStylizedPlatform(new Vector3(oldX - dir * 5.8f, y0 + 3.0f, z0 - 9.0f), new Vector3(5.2f, 7.6f, 4.6f), theme, true, true);

            // Sculpted Landmarks placed CLEANLY ON TOP of the cliff terraces (never clipping inside the wall!)
            SpawnWorldProp(theme.treeAsset, new Vector3(oldX - dir * 2.4f, y0 + 5.2f, z0 - 9.4f), 1.45f);
            SpawnWorldProp(theme.treeAsset, new Vector3(oldX + dir * 2.6f, y0 + 5.2f, z0 - 9.8f), 1.25f);
            SpawnWorldProp(theme.treeAsset, new Vector3(oldX - dir * 6.0f, y0 + 3.0f, z0 - 8.8f), 1.05f);

            // Mossy boulders & lantern post at the base of the cliff guiding the player around the bend
            SpawnBoulderCluster(new Vector3(oldX - dir * 3.4f, y0, z0 - 5.2f), theme, 0.95f);
            SpawnBoulderCluster(new Vector3(oldX + dir * 2.2f, y0, z0 - 5.6f), theme, 0.72f);

            int steps = Mathf.Max(3, Mathf.CeilToInt(Mathf.Abs(dx) / 6.2f));
            for (int i = 0; i <= steps; i++)
            {
                float t = i / (float)steps;
                float px = oldX + dx * t;
                float py = y0 + bendElev * t;
                float pz = z0 - 2.6f - Mathf.Sin(t * Mathf.PI) * 3.4f - t * 6.8f;
                AddStylizedPlatform(new Vector3(px, py, pz), new Vector3(7.4f, 1.3f, 6.4f), theme, false, true);
                if (i == steps / 2)
                {
                    SpawnStar(new Vector3(px, py + 1.4f, pz));
                    SpawnLanternPost(new Vector3(px + dir * 3.1f, py, pz + 2.4f), theme);
                }
            }
            AddStylizedPlatform(new Vector3(newX, y0 + bendElev, z0 - 16f), new Vector3(9.6f, 1.4f, 7.8f), theme, false, true);
        }

        private void BuildMainSectorArena(float cx, float y, float z, BiomeTheme theme, bool isGirl, string grantsLink, string needsLink, int secNum)
        {
            // Terraced descent into puzzle arena
            AddStylizedPlatform(new Vector3(cx, y - 0.8f, z - 6.5f),  new Vector3(7.2f, 1.1f, 5.4f), theme, false, false);
            AddStylizedPlatform(new Vector3(cx, y - 1.8f, z - 16.5f), new Vector3(13.2f, 1.4f, 13.2f), theme, false, true);
            SpawnLanternPost(new Vector3(cx - 5.6f, y - 1.8f, z - 11.2f), theme);
            SpawnLanternPost(new Vector3(cx + 5.6f, y - 1.8f, z - 11.2f), theme);
            SpawnBumper(new Vector3(cx, y - 1.8f, z - 16.5f), theme);
            SpawnStar(new Vector3(cx - 2.6f, y - 0.4f, z - 14f));
            SpawnStar(new Vector3(cx + 2.6f, y - 0.4f, z - 14f));

            if (isGirl)
            {
                // Girl's Crystal Lever powers Boy's Auto-Cycling Pink Co-op Lift!
                SpawnLever(new Vector3(cx, y - 1.8f, z - 19f), grantsLink, LinkColor.Pink, $"S{secNum}: Girl powered Boy's Pink Co-op Lift!");
                // Girl's Exit Gate unlocked by Boy (Blue Teammate-Help Medallion!)
                AddPlatform(new Vector3(cx, y - 1.8f, z - 28f), new Vector3(5.4f, 0.5f, 10f), theme.cliffColor, false);
                SpawnGate(new Vector3(cx, y - 1.8f, z - 29.5f), 5.6f, needsLink, LinkColor.Blue, false);
                SpawnBouncePad(new Vector3(cx, y - 1.8f, z - 36f), 14.5f);
            }
            else
            {
                // Boy escorts Magnetic Orb into Socket to open Girl's Blue Gate!
                SpawnMagneticOrb(new Vector3(cx - 3.2f, y - 0.7f, z - 14.5f), new Vector3(cx + 3.2f, y - 1.8f, z - 19.5f), grantsLink, LinkColor.Blue, $"S{secNum}: Boy docked the Magnetic Orb & opened Girl's Gate!");
                // Boy's Auto-Cycling Pink Co-op Lift (Pink Teammate-Help Medallion!)
                AddPlatform(new Vector3(cx, y - 1.8f, z - 28f), new Vector3(5.4f, 0.5f, 10f), theme.cliffColor, false);
                SpawnCoopLift(new Vector3(cx, y - 1.8f, z - 36f), needsLink, LinkColor.Pink, 3.8f);
            }

            // Upper Plateau & Exit Courtyard
            AddStylizedPlatform(new Vector3(cx, y + 2.0f, z - 46f), new Vector3(11.0f, 1.4f, 10.0f), theme, false, true);
            SpawnWorldProp(theme.treeAsset, new Vector3(cx + (isGirl ? -4.4f : 4.4f), y + 2.0f, z - 49.5f), 1.15f);
            AddStylizedPlatform(new Vector3(cx, y + 2.0f, z - 56f), new Vector3(9.4f, 1.4f, 7.6f), theme, false, true);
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
                AddPlatform(new Vector3(sp.cx - 7.5f, y0, z0 - 1.2f), new Vector3(6.2f, 0.5f, 3.6f), sp.theme.cliffColor, false);
                AddStylizedPlatform(new Vector3(lx, y0, z0 - 8f), new Vector3(6.4f, 1.2f, 13f), sp.theme, false, true);
                AddStylizedPlatform(new Vector3(lx, midY + 1.2f, midZ), new Vector3(6.8f, 1.2f, 22f), sp.theme, false, true);
                SpawnBouncePad(new Vector3(lx, y0, z0 - 12f), 12.5f);
                SpawnLever(new Vector3(lx, midY + 1.2f, midZ), sp.myLink, sp.myCol, $"S{secNum}: Unlocked partner's Side Shortcut Vault!");
                SpawnStar(new Vector3(lx, midY + 2.6f, midZ + 4f));
                SpawnStar(new Vector3(lx, midY + 2.6f, midZ - 4f));
                // Impassable outer biome wall & trees
                AddStylizedPlatform(new Vector3(lx - 3.3f, midY + 3.0f, midZ), new Vector3(1.4f, 3.8f, 14f), sp.theme, true, false);
                SpawnWorldProp(sp.theme.treeAsset, new Vector3(lx - 3.2f, midY + 3.0f, midZ + 4.5f), 1.15f);
                AddStylizedPlatform(new Vector3(lx, y1, z1 + 8f), new Vector3(6.2f, 1.2f, 13f), sp.theme, false, false);
                AddPlatform(new Vector3(sp.cx - 7.5f, y1, z1 + 1.2f), new Vector3(6.2f, 0.5f, 3.6f), sp.theme.cliffColor, false);

                // Right Wing: Teammate-Gated Co-op Shortcut Vault (flanked by impassable walls & trees!)
                float rx = sp.cx + 12.2f;
                AddPlatform(new Vector3(sp.cx + 7.5f, y0, z0 - 1.2f), new Vector3(6.2f, 0.5f, 3.6f), sp.theme.cliffColor, false);
                AddStylizedPlatform(new Vector3(rx, y0, z0 - 8f), new Vector3(6.6f, 1.2f, 13f), sp.theme, false, true);
                SpawnGate(new Vector3(rx, y0, z0 - 11.5f), 5.2f, sp.needLink, sp.needCol, true);
                AddStylizedPlatform(new Vector3(rx - 3.1f, y0 + 2.0f, z0 - 11.5f), new Vector3(1.2f, 3.8f, 1.8f), sp.theme, true, false);
                AddStylizedPlatform(new Vector3(rx + 3.1f, y0 + 2.0f, z0 - 11.5f), new Vector3(1.2f, 3.8f, 1.8f), sp.theme, true, false);
                AddStylizedPlatform(new Vector3(rx, midY + 0.8f, midZ), new Vector3(7.0f, 1.2f, 22f), sp.theme, false, true);
                SpawnStar(new Vector3(rx - 1.5f, midY + 2.2f, midZ + 3f));
                SpawnStar(new Vector3(rx + 1.5f, midY + 2.2f, midZ + 3f));
                SpawnStar(new Vector3(rx - 1.5f, midY + 2.2f, midZ - 3f));
                SpawnStar(new Vector3(rx + 1.5f, midY + 2.2f, midZ - 3f));
                AddStylizedPlatform(new Vector3(rx, y1, z1 + 8f), new Vector3(6.2f, 1.2f, 13f), sp.theme, false, false);
                AddPlatform(new Vector3(sp.cx + 7.5f, y1, z1 + 1.2f), new Vector3(6.2f, 0.5f, 3.6f), sp.theme.cliffColor, false);
            }
        }

        private GameObject AddStylizedPlatform(Vector3 topCenter, Vector3 size, BiomeTheme theme, bool isCliff, bool decorateRim)
        {
            var go = GameObject.CreatePrimitive(PrimitiveType.Cube);
            go.transform.SetParent(_worldRoot, false);
            go.transform.position = topCenter - Vector3.up * (size.y * 0.5f);
            go.transform.localScale = size;

            string matKey = isCliff ? $"cliff_{theme.id}" : $"terr_{theme.id}";
            var mat = GetCachedMat(matKey, () =>
                isCliff
                    ? ChibiAssetLoader.CreateTerrainMaterial(
                        Color.Lerp(theme.groundColor, theme.cliffColor, 0.12f),
                        theme.cliffColor, true, 0f)
                    : ChibiAssetLoader.CreateTerrainMaterial(
                        theme.groundColor,
                        theme.cliffColor, true, 0f));
            go.GetComponent<Renderer>().sharedMaterial = mat;

            // Crisp overhanging biome grass / snow / sand cap lip (offset +0.015m above body to prevent coplanar seam!)
            if (size.x >= 3.0f && size.z >= 3.0f)
            {
                var cap = GameObject.CreatePrimitive(PrimitiveType.Cube);
                Destroy(cap.GetComponent<Collider>());
                cap.name = "BiomeCapRim";
                cap.transform.SetParent(_worldRoot, false);
                float capH = isCliff ? 0.36f : 0.24f;
                cap.transform.position = topCenter + Vector3.up * 0.015f - Vector3.up * (capH * 0.5f);
                cap.transform.localScale = new Vector3(size.x + 0.30f, capH, size.z + 0.30f);
                var capMat = GetCachedMat($"cap_{theme.id}", () =>
                    ChibiAssetLoader.CreateTerrainMaterial(
                        Color.Lerp(theme.groundColor, Color.white, 0.06f),
                        Color.Lerp(theme.groundColor, theme.cliffColor, 0.35f), true, 0f));
                cap.GetComponent<Renderer>().sharedMaterial = capMat;
            }

            // Tapered rocky under-spire beneath floating islands so they read as sculpted sky-rocks!
            if (!isCliff && size.x >= 7.0f && size.z >= 6.0f)
            {
                var rockMat = GetCachedMat($"rock_{theme.id}", () =>
                    ChibiAssetLoader.CreateTerrainMaterial(theme.cliffColor * 0.92f, theme.cliffColor * 0.78f, true, 0f));
                var under1 = GameObject.CreatePrimitive(PrimitiveType.Sphere);
                Destroy(under1.GetComponent<Collider>());
                under1.name = "IslandUnderRock";
                under1.transform.SetParent(_worldRoot, false);
                float u1H = Mathf.Min(4.2f, size.x * 0.36f);
                under1.transform.position = topCenter - Vector3.up * (size.y + u1H * 0.22f);
                under1.transform.localScale = new Vector3(size.x * 0.88f, u1H * 1.1f, size.z * 0.88f);
                under1.GetComponent<Renderer>().sharedMaterial = rockMat;
            }

            // Sprinkle stylized biome flora (grass tufts, wildflowers, pebbles/crystals) along outer rim
            if (decorateRim && size.x >= 5.5f && size.z >= 5.5f)
            {
                DecoratePlatformRim(topCenter, size, theme, isCliff);
            }

            return go;
        }

        private void DecoratePlatformRim(Vector3 topCenter, Vector3 size, BiomeTheme theme, bool isCliff)
        {
            float hx = size.x * 0.5f - 0.65f;
            float hz = size.z * 0.5f - 0.65f;
            int tuftCount = isCliff ? 4 : Mathf.Clamp(Mathf.RoundToInt((size.x + size.z) * 0.28f), 4, 10);

            for (int i = 0; i < tuftCount; i++)
            {
                // Place strictly along outer rim edges so center platforming lanes stay 100% clear
                bool sideEdge = (i % 2 == 0);
                float sx = sideEdge ? ((i % 4 == 0 ? 1f : -1f) * hx) : Mathf.Lerp(-hx, hx, (float)_rng.NextDouble());
                float sz = sideEdge ? Mathf.Lerp(-hz, hz, (float)_rng.NextDouble()) : ((i % 4 == 1 ? 1f : -1f) * hz);
                Vector3 p = new Vector3(topCenter.x + sx, topCenter.y, topCenter.z + sz);

                SpawnGrassTuft(p, theme);
                if (i % 3 == 0)
                    SpawnFlowerPatch(p + new Vector3(0.28f, 0f, -0.22f), theme, 2);
            }
        }

        private void SpawnGrassTuft(Vector3 pos, BiomeTheme theme)
        {
            Color tuftCol = theme.id == BiomeId.Forest ? new Color(0.24f, 0.68f, 0.26f)
                          : theme.id == BiomeId.Desert ? new Color(0.56f, 0.68f, 0.30f)
                          : theme.id == BiomeId.Arctic ? new Color(0.74f, 0.92f, 1.00f)
                          : new Color(0.96f, 0.52f, 0.62f);

            var mat = GetCachedMat($"tuft_{theme.id}", () =>
                ChibiAssetLoader.CreateTerrainMaterial(tuftCol, tuftCol * 0.8f, false, 0.002f));

            for (int b = 0; b < 4; b++)
            {
                var blade = GameObject.CreatePrimitive(PrimitiveType.Cube);
                Destroy(blade.GetComponent<Collider>());
                blade.name = "FloraTuft";
                blade.transform.SetParent(_worldRoot, false);
                float h = 0.22f + (float)_rng.NextDouble() * 0.20f;
                float ang = b * 90f + (float)_rng.NextDouble() * 30f;
                blade.transform.position = pos + new Vector3(Mathf.Cos(ang * Mathf.Deg2Rad) * 0.09f, h * 0.44f, Mathf.Sin(ang * Mathf.Deg2Rad) * 0.09f);
                blade.transform.rotation = Quaternion.Euler(22f, ang, 8f);
                blade.transform.localScale = new Vector3(0.045f, h, 0.085f);
                blade.GetComponent<Renderer>().sharedMaterial = mat;
            }
        }

        private void SpawnFlowerPatch(Vector3 pos, BiomeTheme theme, int count)
        {
            Color[] palette = theme.id == BiomeId.Forest
                ? new[] { new Color(1.00f, 0.62f, 0.78f), new Color(1.00f, 0.90f, 0.36f), new Color(0.98f, 0.98f, 1.00f) }
                : theme.id == BiomeId.Desert
                ? new[] { new Color(1.00f, 0.72f, 0.30f), new Color(0.94f, 0.44f, 0.38f), new Color(0.86f, 0.78f, 0.56f) }
                : theme.id == BiomeId.Arctic
                ? new[] { new Color(0.62f, 0.90f, 1.00f), new Color(0.86f, 0.96f, 1.00f), new Color(0.76f, 0.72f, 1.00f) }
                : new[] { new Color(1.00f, 0.52f, 0.66f), new Color(0.42f, 0.94f, 0.88f), new Color(1.00f, 0.86f, 0.42f) };

            for (int i = 0; i < count; i++)
            {
                int ci = i % palette.Length;
                var mat = GetCachedMat($"flower_{theme.id}_{ci}", () =>
                    ChibiAssetLoader.CreateTerrainMaterial(palette[ci], palette[ci], false, 0f, 0.35f));
                var bud = GameObject.CreatePrimitive(PrimitiveType.Sphere);
                Destroy(bud.GetComponent<Collider>());
                bud.name = "BiomeBlossom";
                bud.transform.SetParent(_worldRoot, false);
                float ox = ((float)_rng.NextDouble() - 0.5f) * 1.15f;
                float oz = ((float)_rng.NextDouble() - 0.5f) * 1.15f;
                float sz = 0.15f + (float)_rng.NextDouble() * 0.11f;
                bud.transform.position = pos + new Vector3(ox, sz * 0.55f, oz);
                bud.transform.localScale = new Vector3(sz, sz * 0.72f, sz);
                bud.GetComponent<Renderer>().sharedMaterial = mat;
            }
        }

        private void SpawnBoulderCluster(Vector3 pos, BiomeTheme theme, float scale)
        {
            Color rockCol = Color.Lerp(theme.cliffColor, new Color(0.58f, 0.58f, 0.62f), 0.38f);
            var mat = GetCachedMat($"boulder_{theme.id}", () =>
                ChibiAssetLoader.CreateTerrainMaterial(rockCol, theme.cliffColor * 0.85f, true, 0.008f));

            for (int i = 0; i < 2; i++)
            {
                var rock = GameObject.CreatePrimitive(PrimitiveType.Sphere);
                Destroy(rock.GetComponent<Collider>());
                rock.name = "StylizedBoulder";
                rock.transform.SetParent(_worldRoot, false);
                float s = scale * (i == 0 ? 1.0f : 0.62f);
                rock.transform.position = pos + new Vector3(i * 0.55f * scale, s * 0.36f, i * -0.35f * scale);
                rock.transform.localScale = new Vector3(s * 1.15f, s * 0.78f, s * 0.96f);
                rock.transform.rotation = Quaternion.Euler(0f, i * 42f + 15f, 0f);
                rock.GetComponent<Renderer>().sharedMaterial = mat;
            }
        }

        private void SpawnLanternPost(Vector3 pos, BiomeTheme theme)
        {
            Color woodCol = theme.id == BiomeId.Arctic ? new Color(0.56f, 0.72f, 0.88f)
                          : theme.id == BiomeId.Desert ? new Color(0.68f, 0.48f, 0.30f)
                          : new Color(0.46f, 0.30f, 0.20f);
            var woodMat = GetCachedMat($"wood_{theme.id}", () =>
                ChibiAssetLoader.CreateTerrainMaterial(woodCol, woodCol * 0.8f, false, 0.006f));
            var glowMat = GetCachedMat("lantern_glow", () =>
                ChibiAssetLoader.CreateTerrainMaterial(new Color(1.00f, 0.90f, 0.52f), new Color(1f, 0.8f, 0.3f), false, 0.006f, 0.92f));

            var post = GameObject.CreatePrimitive(PrimitiveType.Cylinder);
            Destroy(post.GetComponent<Collider>());
            post.name = "LanternPost";
            post.transform.SetParent(_worldRoot, false);
            post.transform.position = pos + Vector3.up * 0.95f;
            post.transform.localScale = new Vector3(0.16f, 0.95f, 0.16f);
            post.GetComponent<Renderer>().sharedMaterial = woodMat;

            var cap = GameObject.CreatePrimitive(PrimitiveType.Cube);
            Destroy(cap.GetComponent<Collider>());
            cap.transform.SetParent(_worldRoot, false);
            cap.transform.position = pos + Vector3.up * 2.18f;
            cap.transform.localScale = new Vector3(0.44f, 0.14f, 0.44f);
            cap.GetComponent<Renderer>().sharedMaterial = woodMat;

            var bulb = GameObject.CreatePrimitive(PrimitiveType.Sphere);
            Destroy(bulb.GetComponent<Collider>());
            bulb.transform.SetParent(_worldRoot, false);
            bulb.transform.position = pos + Vector3.up * 1.94f;
            bulb.transform.localScale = Vector3.one * 0.34f;
            bulb.GetComponent<Renderer>().sharedMaterial = glowMat;
        }

        private void SpawnFenceSegment(Vector3 a, Vector3 b, BiomeTheme theme)
        {
            Color woodCol = theme.id == BiomeId.Arctic ? new Color(0.58f, 0.74f, 0.88f) : new Color(0.52f, 0.34f, 0.22f);
            var woodMat = GetCachedMat($"wood_{theme.id}", () =>
                ChibiAssetLoader.CreateTerrainMaterial(woodCol, woodCol * 0.8f, false, 0.006f));

            int posts = 4;
            for (int i = 0; i <= posts; i++)
            {
                Vector3 p = Vector3.Lerp(a, b, i / (float)posts);
                var post = GameObject.CreatePrimitive(PrimitiveType.Cube);
                Destroy(post.GetComponent<Collider>());
                post.name = "FencePost";
                post.transform.SetParent(_worldRoot, false);
                post.transform.position = p + Vector3.up * 0.48f;
                post.transform.localScale = new Vector3(0.16f, 0.96f, 0.16f);
                post.GetComponent<Renderer>().sharedMaterial = woodMat;
            }
            var rail = GameObject.CreatePrimitive(PrimitiveType.Cube);
            Destroy(rail.GetComponent<Collider>());
            rail.name = "FenceRail";
            rail.transform.SetParent(_worldRoot, false);
            rail.transform.position = (a + b) * 0.5f + Vector3.up * 0.68f;
            rail.transform.localScale = new Vector3(Vector3.Distance(a, b), 0.12f, 0.10f);
            rail.GetComponent<Renderer>().sharedMaterial = woodMat;
        }

        private void BuildSkyboundBackdrop(float realmX, BiomeTheme theme, float endZ)
        {
            var cloudMat = GetCachedMat("skybound_cloud", () =>
                ChibiAssetLoader.CreateTerrainMaterial(new Color(0.98f, 0.99f, 1.00f), new Color(0.86f, 0.91f, 0.98f), false, 0f, 0.28f));
            var waterfallMat = GetCachedMat("sky_waterfall", () =>
                ChibiAssetLoader.CreateWaterMaterial(new Color(0.54f, 0.88f, 1.00f)));

            // 1. Organic Sculpted Distant Parallax Floating Sky Islands ringing the horizon!
            int islandCount = 14;
            for (int i = 0; i < islandCount; i++)
            {
                float side = (i % 2 == 0) ? -1f : 1f;
                float distX = side * (36f + (float)_rng.NextDouble() * 44f);
                float posZ  = 24f - i * 24f + ((float)_rng.NextDouble() - 0.5f) * 14f;
                float posY  = -1f + (float)_rng.NextDouble() * 20f;
                float w     = 11f + (float)_rng.NextDouble() * 14f;
                float d     = 9f + (float)_rng.NextDouble() * 11f;
                float h     = 4.5f + (float)_rng.NextDouble() * 4.5f;

                Vector3 center = new Vector3(realmX + distX, posY, posZ);
                var isl = GameObject.CreatePrimitive(PrimitiveType.Sphere);
                Destroy(isl.GetComponent<Collider>());
                isl.name = "SkyIsland_Distant";
                isl.transform.SetParent(_worldRoot, false);
                isl.transform.position = center;
                isl.transform.localScale = new Vector3(w, h, d);
                isl.GetComponent<Renderer>().sharedMaterial = GetCachedMat($"terr_{theme.id}", () =>
                    ChibiAssetLoader.CreateTerrainMaterial(theme.groundColor, theme.cliffColor, true, 0f));

                // Organic tapered rocky under-mound
                var spire = GameObject.CreatePrimitive(PrimitiveType.Sphere);
                Destroy(spire.GetComponent<Collider>());
                spire.transform.SetParent(_worldRoot, false);
                spire.transform.position = center - Vector3.up * (h * 0.55f);
                spire.transform.localScale = new Vector3(w * 0.62f, h * 1.45f, d * 0.62f);
                spire.GetComponent<Renderer>().sharedMaterial = GetCachedMat($"rock_{theme.id}", () =>
                    ChibiAssetLoader.CreateTerrainMaterial(theme.cliffColor * 0.92f, theme.cliffColor * 0.78f, true, 0f));

                // Mini landmark silhouette on top of every other floating island
                if (i % 2 == 0)
                    SpawnWorldProp(theme.treeAsset, center + Vector3.up * (h * 0.42f), 1.45f);

                // Cascading sky-waterfall ribbon on high floating islands!
                if (i % 3 == 0 && posY > 4f)
                {
                    var fall = GameObject.CreatePrimitive(PrimitiveType.Cylinder);
                    Destroy(fall.GetComponent<Collider>());
                    fall.name = "SkyWaterfall";
                    fall.transform.SetParent(_worldRoot, false);
                    fall.transform.position = center + new Vector3(-side * (w * 0.36f), -10f, 0f);
                    fall.transform.localScale = new Vector3(1.4f, 11f, 0.45f);
                    fall.GetComponent<Renderer>().sharedMaterial = waterfallMat;
                }
            }

            // 2. Soft Puffy Cloud Sea FAR BELOW the canyon floor (y = -15 to -23, never intersecting gameplay!)
            for (int c = 0; c < 18; c++)
            {
                float cx = realmX + ((float)_rng.NextDouble() - 0.5f) * 110f;
                float cz = 18f - c * 18f + ((float)_rng.NextDouble() - 0.5f) * 14f;
                float cy = -15.5f - (float)_rng.NextDouble() * 7.5f;

                for (int p = 0; p < 3; p++)
                {
                    var puff = GameObject.CreatePrimitive(PrimitiveType.Sphere);
                    Destroy(puff.GetComponent<Collider>());
                    puff.name = "LowCloudSea";
                    puff.transform.SetParent(_worldRoot, false);
                    float r = 7.5f + (float)_rng.NextDouble() * 6.5f;
                    puff.transform.position = new Vector3(cx + (p - 1) * (r * 0.65f), cy + (p == 1 ? 1.4f : 0f), cz + (p % 2) * 2.2f);
                    puff.transform.localScale = new Vector3(r * 1.6f, r * 0.55f, r * 1.25f);
                    puff.GetComponent<Renderer>().sharedMaterial = cloudMat;
                }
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
            var go = GameObject.CreatePrimitive(PrimitiveType.Cube);
            go.name = "CoopGate";
            go.transform.SetParent(_worldRoot, false);
            go.transform.position = pos + Vector3.up * 1.9f;
            go.transform.localScale = new Vector3(width, 3.8f, 0.5f);
            go.GetComponent<Renderer>().material = ChibiAssetLoader.CreateTerrainMaterial(GameConfig.GetLinkColor(col), false, 0.01f, 0.35f);
            var gate = go.AddComponent<CoopGate>();
            gate.linkId = linkId;
            gate.color = col;
            gate.isSideGate = isSide;
            gate.marker = TeammateMarkVisual.Create(go.transform, new Vector3(0f, 0.72f, 0f), col);
        }

        private void SpawnCoopLift(Vector3 pos, string linkId, LinkColor col, float liftH)
        {
            var go = AddPlatform(pos, new Vector3(5.6f, 0.5f, 5.6f), GameConfig.GetLinkColor(col), false);
            go.name = "CoopLift";
            var lift = go.AddComponent<CoopLift>();
            lift.linkId = linkId;
            lift.color = col;
            lift.liftHeight = liftH;
            lift.marker = TeammateMarkVisual.Create(go.transform, new Vector3(0f, 5.4f, 0f), col);
        }

        private void SpawnLever(Vector3 pos, string linkId, LinkColor col, string msg)
        {
            var go = GameObject.CreatePrimitive(PrimitiveType.Sphere);
            Destroy(go.GetComponent<Collider>());
            go.name = "CrystalLever";
            go.transform.SetParent(_worldRoot, false);
            go.transform.position = pos + Vector3.up * 1.1f;
            go.transform.localScale = Vector3.one * 0.75f;
            go.GetComponent<Renderer>().material = ChibiAssetLoader.CreateTerrainMaterial(GameConfig.GetLinkColor(col), false, 0.01f, 0.8f);
            var lv = go.AddComponent<CrystalLever>();
            lv.linkId = linkId;
            lv.color = col;
            lv.unlockMessage = msg;
        }

        private void SpawnMagneticOrb(Vector3 orbPos, Vector3 sockPos, string linkId, LinkColor col, string msg)
        {
            var sock = GameObject.CreatePrimitive(PrimitiveType.Cylinder);
            Destroy(sock.GetComponent<Collider>());
            sock.transform.SetParent(_worldRoot, false);
            sock.transform.position = sockPos + Vector3.up * 0.3f;
            sock.transform.localScale = new Vector3(1.4f, 0.35f, 1.4f);
            sock.GetComponent<Renderer>().material = ChibiAssetLoader.CreateTerrainMaterial(GameConfig.GetLinkColor(col), false, 0.01f, 0.5f);

            var orb = GameObject.CreatePrimitive(PrimitiveType.Sphere);
            Destroy(orb.GetComponent<Collider>());
            orb.transform.SetParent(_worldRoot, false);
            orb.transform.position = orbPos;
            orb.transform.localScale = Vector3.one * 0.85f;
            orb.GetComponent<Renderer>().material = ChibiAssetLoader.CreateTerrainMaterial(GameConfig.GetLinkColor(col), false, 0.01f, 0.9f);
            var mo = orb.AddComponent<MagneticOrb>();
            mo.linkId = linkId;
            mo.color = col;
            mo.socketPos = sockPos;
            mo.unlockMessage = msg;
        }

        private void SpawnBouncePad(Vector3 pos, float launchVel)
        {
            var go = GameObject.CreatePrimitive(PrimitiveType.Cylinder);
            Destroy(go.GetComponent<Collider>());
            go.transform.SetParent(_worldRoot, false);
            go.transform.position = pos + Vector3.up * 0.25f;
            go.transform.localScale = new Vector3(1.8f, 0.25f, 1.8f);
            go.GetComponent<Renderer>().material = ChibiAssetLoader.CreateTerrainMaterial(new Color(1f, 0.45f, 0.65f), false, 0.01f, 0.5f);
            var bp = go.AddComponent<BouncePad>();
            bp.launchVelocity = launchVel;
        }

        private void SpawnStar(Vector3 pos)
        {
            var go = GameObject.CreatePrimitive(PrimitiveType.Cube);
            Destroy(go.GetComponent<Collider>());
            go.transform.SetParent(_worldRoot, false);
            go.transform.position = pos;
            go.transform.localScale = Vector3.one * 0.58f;
            go.transform.rotation = Quaternion.Euler(45f, 45f, 45f);
            go.GetComponent<Renderer>().material = ChibiAssetLoader.CreateTerrainMaterial(new Color(1f, 0.86f, 0.22f), false, 0.01f, 0.95f);
            go.AddComponent<CollectibleStar>();
            TotalStars++;
        }

        private void SpawnPortal(Vector3 pos, Vector3 dest, string msg)
        {
            var go = GameObject.CreatePrimitive(PrimitiveType.Cylinder);
            Destroy(go.GetComponent<Collider>());
            go.transform.SetParent(_worldRoot, false);
            go.transform.position = pos + Vector3.up * 1.5f;
            go.transform.localScale = new Vector3(2.2f, 0.2f, 2.2f);
            go.transform.rotation = Quaternion.Euler(90f, 0f, 0f);
            go.GetComponent<Renderer>().material = ChibiAssetLoader.CreateTerrainMaterial(new Color(1f, 0.84f, 0.24f), false, 0.01f, 0.9f);
            var wp = go.AddComponent<WarpPortal>();
            wp.destination = dest;
            wp.message = msg;
        }
    }
}
