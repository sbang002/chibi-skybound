using System;
using System.Collections.Generic;
using UnityEngine;

namespace ChibiSkybound
{
    public enum BiomeId { Forest, Desert, Arctic, Ocean }
    public enum GameMode { Cozy, Arcade }
    public enum LinkColor { Pink, Blue, Gold }

    [Serializable]
    public class BiomeTheme
    {
        public BiomeId id;
        public string displayName;
        public Color groundColor;
        public Color cliffColor;
        public Color trapColor;
        public Color skyColor;
        public Color fogColor;
        public string treeAsset;
        public string animalAsset;
        public string obstacleAsset;
        public string animalName;
        public string animalPower;
    }

    [Serializable]
    public class ChapterConfig
    {
        public string id;
        public string title;
        public BiomeId girlBiome;
        public BiomeId boyBiome;
        public BiomeId endBiome;
        public int[] sectorOrder;
        public float[] girlCurve;
        public float[] boyCurve;
        public float timeLimit = 1800f;
    }

    public static class GameConfig
    {
        public const float BaseGirlX = -140f;
        public const float BaseBoyX  =  140f;
        public const int MaxHearts   = 5;

        public static Color GetLinkColor(LinkColor c)
        {
            switch (c)
            {
                case LinkColor.Pink: return new Color(1.00f, 0.42f, 0.64f);
                case LinkColor.Blue: return new Color(0.28f, 0.78f, 1.00f);
                default:             return new Color(1.00f, 0.84f, 0.24f);
            }
        }

        public static readonly Dictionary<BiomeId, BiomeTheme> Biomes = new Dictionary<BiomeId, BiomeTheme>
        {
            {
                BiomeId.Forest, new BiomeTheme
                {
                    id = BiomeId.Forest, displayName = "Forest",
                    groundColor = new Color(0.42f, 0.76f, 0.40f),
                    cliffColor  = new Color(0.46f, 0.36f, 0.28f),
                    trapColor   = new Color(0.18f, 0.32f, 0.20f),
                    skyColor    = new Color(0.52f, 0.82f, 0.98f),
                    fogColor    = new Color(0.76f, 0.90f, 0.96f),
                    treeAsset = "forest_tree", animalAsset = "forest_fox", obstacleAsset = "forest_obstacle",
                    animalName = "Forest Fox", animalPower = "+22% Nimble Speed (11s)"
                }
            },
            {
                BiomeId.Desert, new BiomeTheme
                {
                    id = BiomeId.Desert, displayName = "Desert",
                    groundColor = new Color(0.92f, 0.78f, 0.46f),
                    cliffColor  = new Color(0.74f, 0.48f, 0.30f),
                    trapColor   = new Color(0.76f, 0.56f, 0.24f),
                    skyColor    = new Color(0.98f, 0.78f, 0.54f),
                    fogColor    = new Color(0.96f, 0.84f, 0.66f),
                    treeAsset = "desert_ruin", animalAsset = "desert_fennec", obstacleAsset = "desert_obstacle",
                    animalName = "Desert Fennec", animalPower = "+1 Bonus Star & Wind Shield"
                }
            },
            {
                BiomeId.Arctic, new BiomeTheme
                {
                    id = BiomeId.Arctic, displayName = "Arctic",
                    groundColor = new Color(0.84f, 0.94f, 1.00f),
                    cliffColor  = new Color(0.46f, 0.64f, 0.82f),
                    trapColor   = new Color(0.20f, 0.44f, 0.68f),
                    skyColor    = new Color(0.44f, 0.72f, 0.94f),
                    fogColor    = new Color(0.78f, 0.90f, 0.98f),
                    treeAsset = "arctic_pine", animalAsset = "arctic_penguin", obstacleAsset = "arctic_obstacle",
                    animalName = "Scarf Penguin", animalPower = "Anti-Slip Glacier Grip"
                }
            },
            {
                BiomeId.Ocean, new BiomeTheme
                {
                    id = BiomeId.Ocean, displayName = "Ocean",
                    groundColor = new Color(0.92f, 0.64f, 0.58f),
                    cliffColor  = new Color(0.28f, 0.54f, 0.66f),
                    trapColor   = new Color(0.12f, 0.46f, 0.64f),
                    skyColor    = new Color(0.38f, 0.80f, 0.94f),
                    fogColor    = new Color(0.68f, 0.90f, 0.96f),
                    treeAsset = "ocean_coral", animalAsset = "ocean_otter", obstacleAsset = "ocean_obstacle",
                    animalName = "Pearl Otter", animalPower = "Buoyant High-Jump Blessing"
                }
            }
        };

        public static readonly ChapterConfig[] Chapters = new ChapterConfig[]
        {
            new ChapterConfig
            {
                id = "ch1", title = "1. Forest <-> Desert -> Oasis",
                girlBiome = BiomeId.Forest, boyBiome = BiomeId.Desert, endBiome = BiomeId.Forest,
                sectorOrder = new[] { 0, 1, 2, 3, 4, 5 },
                girlCurve   = new[] { -18f, 14f, -22f, 12f, 22f, 0f },
                boyCurve    = new[] {  18f,-16f,  20f,-12f,-22f, 0f }
            },
            new ChapterConfig
            {
                id = "ch2", title = "2. Arctic <-> Ocean -> Reef",
                girlBiome = BiomeId.Arctic, boyBiome = BiomeId.Ocean, endBiome = BiomeId.Ocean,
                sectorOrder = new[] { 2, 0, 4, 1, 3, 5 },
                girlCurve   = new[] {  20f,-14f,  22f,-18f, 14f, 0f },
                boyCurve    = new[] { -20f, 16f, -22f, 18f,-12f, 0f }
            },
            new ChapterConfig
            {
                id = "ch3", title = "3. Desert <-> Arctic -> Frost",
                girlBiome = BiomeId.Desert, boyBiome = BiomeId.Arctic, endBiome = BiomeId.Arctic,
                sectorOrder = new[] { 1, 4, 0, 3, 2, 5 },
                girlCurve   = new[] { -22f,-10f,  18f, 24f,-16f, 0f },
                boyCurve    = new[] {  22f,  8f, -18f,-24f, 16f, 0f }
            },
            new ChapterConfig
            {
                id = "ch4", title = "4. Forest <-> Ocean -> Sky",
                girlBiome = BiomeId.Forest, boyBiome = BiomeId.Ocean, endBiome = BiomeId.Desert,
                sectorOrder = new[] { 4, 2, 1, 0, 3, 5 },
                girlCurve   = new[] {  16f, 24f, -18f,-22f, 18f, 0f },
                boyCurve    = new[] { -16f,-24f,  18f, 22f,-18f, 0f }
            }
        };
    }
}
