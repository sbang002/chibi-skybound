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
        public Vector3 GoalPosition { get; private set; }
        public int TotalStars { get; private set; }

        public void BuildChapter(ChapterConfig cfg, out Vector3 girlSpawn, out Vector3 boySpawn)
        {
            if (_worldRoot != null) Destroy(_worldRoot.gameObject);
            _worldRoot = new GameObject("World_" + cfg.id).transform;
            TotalStars = 0;

            float gx = GameConfig.BaseGirlX;
            float bx = GameConfig.BaseBoyX;
            float z = 0f, y = 0f;

            var gTheme = GameConfig.Biomes[cfg.girlBiome];
            var bTheme = GameConfig.Biomes[cfg.boyBiome];
            var eTheme = GameConfig.Biomes[cfg.endBiome];

            // Starting Glade / Oasis Courtyards
            AddPlatform(new Vector3(gx, 0f, 0f), new Vector3(10f, 1.2f, 8f), gTheme.groundColor, true);
            AddPlatform(new Vector3(bx, 0f, 0f), new Vector3(10f, 1.2f, 8f), bTheme.groundColor, true);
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

                    // 4. Natural Biome Trap Floor beneath the winding gorge
                    AddTrapFloor(new Vector3(gx, yStart - 6.2f, (zStart + z) * 0.5f), new Vector3(62f, 0.5f, 76f), gTheme.trapColor);
                    AddTrapFloor(new Vector3(bx, yStart - 6.2f, (zStart + z) * 0.5f), new Vector3(62f, 0.5f, 76f), bTheme.trapColor);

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
                    AddPlatform(new Vector3(0f, y, arrZ), new Vector3(18f, 1.4f, 14f), eTheme.groundColor, true);
                    SpawnWorldProp(gTheme.treeAsset, new Vector3(-7.2f, y, arrZ + 4f), 1.3f);
                    SpawnWorldProp(bTheme.treeAsset, new Vector3( 7.2f, y, arrZ + 4f), 1.3f);
                    SpawnCritter(new Vector3(-4.5f, y, arrZ + 3f), cfg.girlBiome);
                    SpawnCritter(new Vector3( 4.5f, y, arrZ + 3f), cfg.boyBiome);

                    // Grand Stairway UP to the Dual Summit Plaza
                    for (int st = 0; st < 5; st++)
                        AddPlatform(new Vector3(0f, y + st * 0.65f, arrZ - 9f - st * 3.2f), new Vector3(11f, 0.8f, 3.6f), eTheme.groundColor, true);

                    float sumY = y + 3.25f;
                    float sumZ = arrZ - 29f;
                    AddPlatform(new Vector3(0f, sumY, sumZ), new Vector3(16f, 1.6f, 12f), eTheme.groundColor, true);
                    AddPlatform(new Vector3(-1.8f, sumY + 0.1f, sumZ), new Vector3(2.2f, 0.2f, 2.2f), GameConfig.GetLinkColor(LinkColor.Pink), false);
                    AddPlatform(new Vector3( 1.8f, sumY + 0.1f, sumZ), new Vector3(2.2f, 0.2f, 2.2f), GameConfig.GetLinkColor(LinkColor.Blue), false);
                    AddTrapFloor(new Vector3(0f, y - 6.5f, arrZ - 14f), new Vector3(54f, 0.5f, 58f), eTheme.trapColor);
                    GoalPosition = new Vector3(0f, sumY, sumZ);
                }
            }
        }

        private void BuildWindingCornerBend(float oldX, float newX, float y0, float z0, BiomeTheme theme, float bendElev)
        {
            float dx = newX - oldX;
            float dir = dx >= 0f ? 1f : -1f;

            // Towering Sightline-Blocking Cliff Buttress + Giant Sculpted Landmarks ahead of oldX!
            AddPlatform(new Vector3(oldX, y0 + 5.5f, z0 - 9.2f), new Vector3(11.5f, 14f, 5.2f), theme.cliffColor, true);
            SpawnWorldProp(theme.treeAsset, new Vector3(oldX - dir * 2.8f, y0 + 1.0f, z0 - 7.8f), 1.85f);
            SpawnWorldProp(theme.treeAsset, new Vector3(oldX + dir * 2.4f, y0 + 0.8f, z0 - 8.4f), 1.65f);

            int steps = Mathf.Max(3, Mathf.CeilToInt(Mathf.Abs(dx) / 6.2f));
            for (int i = 0; i <= steps; i++)
            {
                float t = i / (float)steps;
                float px = oldX + dx * t;
                float py = y0 + bendElev * t;
                float pz = z0 - 2.6f - Mathf.Sin(t * Mathf.PI) * 3.4f - t * 6.8f;
                AddPlatform(new Vector3(px, py, pz), new Vector3(7.4f, 1.2f, 6.4f), theme.groundColor, true);
                if (i == steps / 2) SpawnStar(new Vector3(px, py + 1.4f, pz));
            }
            AddPlatform(new Vector3(newX, y0 + bendElev, z0 - 16f), new Vector3(9.6f, 1.2f, 7.8f), theme.groundColor, true);
        }

        private void BuildMainSectorArena(float cx, float y, float z, BiomeTheme theme, bool isGirl, string grantsLink, string needsLink, int secNum)
        {
            // Terraced descent into puzzle arena
            AddPlatform(new Vector3(cx, y - 0.8f, z - 6.5f),  new Vector3(7.2f, 1.0f, 5.4f), theme.groundColor, true);
            AddPlatform(new Vector3(cx, y - 1.8f, z - 16.5f), new Vector3(13.0f, 1.2f, 13.0f), theme.groundColor, true);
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
            AddPlatform(new Vector3(cx, y + 2.0f, z - 46f), new Vector3(11.0f, 1.2f, 10.0f), theme.groundColor, true);
            AddPlatform(new Vector3(cx, y + 2.0f, z - 56f), new Vector3(9.4f, 1.2f, 7.6f), theme.groundColor, true);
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
                AddPlatform(new Vector3(lx, y0, z0 - 8f), new Vector3(6.4f, 1.0f, 13f), sp.theme.groundColor, true);
                AddPlatform(new Vector3(lx, midY + 1.2f, midZ), new Vector3(6.8f, 1.1f, 22f), sp.theme.groundColor, true);
                SpawnBouncePad(new Vector3(lx, y0, z0 - 12f), 12.5f);
                SpawnLever(new Vector3(lx, midY + 1.2f, midZ), sp.myLink, sp.myCol, $"S{secNum}: Unlocked partner's Side Shortcut Vault!");
                SpawnStar(new Vector3(lx, midY + 2.6f, midZ + 4f));
                SpawnStar(new Vector3(lx, midY + 2.6f, midZ - 4f));
                // Impassable outer biome wall & trees
                AddPlatform(new Vector3(lx - 3.3f, midY + 3.0f, midZ), new Vector3(1.2f, 3.6f, 14f), sp.theme.cliffColor, true);
                SpawnWorldProp(sp.theme.treeAsset, new Vector3(lx - 2.4f, midY + 1.2f, midZ + 5f), 1.2f);
                AddPlatform(new Vector3(lx, y1, z1 + 8f), new Vector3(6.2f, 1.0f, 13f), sp.theme.groundColor, true);
                AddPlatform(new Vector3(sp.cx - 7.5f, y1, z1 + 1.2f), new Vector3(6.2f, 0.5f, 3.6f), sp.theme.cliffColor, false);

                // Right Wing: Teammate-Gated Co-op Shortcut Vault (flanked by impassable walls & trees!)
                float rx = sp.cx + 12.2f;
                AddPlatform(new Vector3(sp.cx + 7.5f, y0, z0 - 1.2f), new Vector3(6.2f, 0.5f, 3.6f), sp.theme.cliffColor, false);
                AddPlatform(new Vector3(rx, y0, z0 - 8f), new Vector3(6.6f, 1.0f, 13f), sp.theme.groundColor, true);
                SpawnGate(new Vector3(rx, y0, z0 - 11.5f), 5.2f, sp.needLink, sp.needCol, true);
                AddPlatform(new Vector3(rx - 3.1f, y0 + 2.0f, z0 - 11.5f), new Vector3(1.1f, 3.8f, 1.8f), sp.theme.cliffColor, true);
                AddPlatform(new Vector3(rx + 3.1f, y0 + 2.0f, z0 - 11.5f), new Vector3(1.1f, 3.8f, 1.8f), sp.theme.cliffColor, true);
                AddPlatform(new Vector3(rx, midY + 0.8f, midZ), new Vector3(7.0f, 1.1f, 22f), sp.theme.groundColor, true);
                SpawnStar(new Vector3(rx - 1.5f, midY + 2.2f, midZ + 3f));
                SpawnStar(new Vector3(rx + 1.5f, midY + 2.2f, midZ + 3f));
                SpawnStar(new Vector3(rx - 1.5f, midY + 2.2f, midZ - 3f));
                SpawnStar(new Vector3(rx + 1.5f, midY + 2.2f, midZ - 3f));
                AddPlatform(new Vector3(rx, y1, z1 + 8f), new Vector3(6.2f, 1.0f, 13f), sp.theme.groundColor, true);
                AddPlatform(new Vector3(sp.cx + 7.5f, y1, z1 + 1.2f), new Vector3(6.2f, 0.5f, 3.6f), sp.theme.cliffColor, false);
            }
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
            var go = AddPlatform(pos, size, col, false);
            go.name = "TrapFloor";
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
