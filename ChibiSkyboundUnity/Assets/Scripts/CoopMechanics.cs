using System;
using System.Collections.Generic;
using UnityEngine;

namespace ChibiSkybound
{
    /// <summary>
    /// Central cross-realm link bus: whenever Girl or Boy solves a switch, plate, orb, or side lever,
    /// linked gates, lifts, drawbridges, and Teammate-Help Medallions react immediately.
    /// </summary>
    public class LinkStateManager : MonoBehaviour
    {
        public static LinkStateManager Instance { get; private set; }
        public event Action<string, LinkColor> OnLinkUnlocked;

        private readonly HashSet<string> _activeLinks = new HashSet<string>();

        private void Awake() => Instance = this;

        public void ClearAll() => _activeLinks.Clear();

        public bool IsActive(string linkId) => !string.IsNullOrEmpty(linkId) && _activeLinks.Contains(linkId);

        public void SetLink(string linkId, bool active, LinkColor col = LinkColor.Gold)
        {
            if (string.IsNullOrEmpty(linkId)) return;
            if (active)
            {
                if (_activeLinks.Add(linkId))
                    OnLinkUnlocked?.Invoke(linkId, col);
            }
            else
            {
                _activeLinks.Remove(linkId);
            }
        }
    }

    /// <summary>
    /// Floating 3D Teammate-Help Medallion (Pink = Ask Girl, Blue = Ask Boy, Gold = Both Sync)
    /// hovering above every partner-locked gate, lift, drawbridge, or side-path vault.
    /// </summary>
    public class TeammateMarkVisual : MonoBehaviour
    {
        public LinkColor linkColor;
        private Vector3 _basePos;

        public static TeammateMarkVisual Create(Transform parent, Vector3 localPos, LinkColor col)
        {
            var root = new GameObject("TeammateMark_" + col);
            root.transform.SetParent(parent, false);
            root.transform.localPosition = localPos;

            Color c = GameConfig.GetLinkColor(col);
            var ring = GameObject.CreatePrimitive(PrimitiveType.Cylinder);
            Destroy(ring.GetComponent<Collider>());
            ring.transform.SetParent(root.transform, false);
            ring.transform.localScale = new Vector3(1.15f, 0.08f, 1.15f);
            ring.transform.localRotation = Quaternion.Euler(90f, 0f, 0f);
            ring.GetComponent<Renderer>().material = ChibiAssetLoader.CreateTerrainMaterial(Color.white, false, 0.01f, 0.85f);

            var emblem = GameObject.CreatePrimitive(col == LinkColor.Pink ? PrimitiveType.Sphere : PrimitiveType.Cube);
            Destroy(emblem.GetComponent<Collider>());
            emblem.transform.SetParent(root.transform, false);
            emblem.transform.localScale = new Vector3(0.55f, 0.55f, 0.28f);
            emblem.GetComponent<Renderer>().material = ChibiAssetLoader.CreateTerrainMaterial(c, false, 0.01f, 0.92f);

            var mark = root.AddComponent<TeammateMarkVisual>();
            mark.linkColor = col;
            mark._basePos = localPos;
            return mark;
        }

        private void Update()
        {
            transform.localPosition = _basePos + Vector3.up * (Mathf.Sin(Time.time * 3.4f) * 0.24f);
            transform.Rotate(Vector3.up, 85f * Time.deltaTime, Space.Self);
        }
    }

    public class CoopGate : MonoBehaviour
    {
        public string linkId;
        public LinkColor color;
        public bool isSideGate;
        public TeammateMarkVisual marker;

        private Vector3 _closedPos;
        private float _openT;
        private Collider _col;

        public bool IsLocked => _openT < 0.8f;

        private void Start()
        {
            _closedPos = transform.position;
            _col = GetComponentInChildren<Collider>();
        }

        private void Update()
        {
            bool unlocked = LinkStateManager.Instance != null && LinkStateManager.Instance.IsActive(linkId);
            _openT = Mathf.MoveTowards(_openT, unlocked ? 1f : 0f, Time.deltaTime * 2.4f);
            transform.position = _closedPos + Vector3.up * (_openT * 4.5f);
            if (_col != null) _col.enabled = _openT < 0.75f;
            if (marker != null) marker.gameObject.SetActive(_openT < 0.75f);
        }
    }

    /// <summary>
    /// Auto-cycling Co-op Lift: once powered by partner, smoothly cycles up and down with
    /// 2.0s top / 1.8s bottom dwell pauses so falling off an upper plateau never strands you!
    /// </summary>
    public class CoopLift : MonoBehaviour
    {
        public string linkId;
        public LinkColor color;
        public float liftHeight = 5.5f;
        public TeammateMarkVisual marker;

        private Vector3 _basePos;
        private float _cycle;
        private float _liftT;

        public Vector3 Delta { get; private set; }
        public bool IsPowered => LinkStateManager.Instance != null && LinkStateManager.Instance.IsActive(linkId);

        private void Start() => _basePos = transform.position;

        private void Update()
        {
            Vector3 prev = transform.position;
            bool on = IsPowered;
            if (marker != null) marker.gameObject.SetActive(!on);

            float target = 0f;
            if (on)
            {
                _cycle += Time.deltaTime;
                float ph = _cycle % 7.6f;
                if (ph < 1.9f) target = ph / 1.9f;
                else if (ph < 3.9f) target = 1f;
                else if (ph < 5.8f) target = 1f - (ph - 3.9f) / 1.9f;
                else target = 0f;
                _liftT = Mathf.Lerp(_liftT, target, Mathf.Min(1f, Time.deltaTime * 5.5f));
            }
            else
            {
                _cycle = 0f;
                _liftT = Mathf.Lerp(_liftT, 0f, Mathf.Min(1f, Time.deltaTime * 2.6f));
            }

            transform.position = _basePos + Vector3.up * (liftHeight * _liftT);
            Delta = transform.position - prev;
        }
    }

    public class CrystalLever : MonoBehaviour
    {
        public string linkId;
        public LinkColor color;
        public string unlockMessage;
        public bool activated;

        private Renderer _orbRenderer;

        private void Start()
        {
            _orbRenderer = GetComponentInChildren<Renderer>();
        }

        private void Update()
        {
            if (activated || GameManager.Instance == null) return;
            foreach (var ch in GameManager.Instance.Characters)
            {
                if (ch == null) continue;
                if (Vector3.Distance(ch.transform.position, transform.position) < 1.85f)
                {
                    activated = true;
                    LinkStateManager.Instance.SetLink(linkId, true, color);
                    if (_orbRenderer != null) _orbRenderer.material.SetColor("_Color", new Color(0.34f, 0.98f, 0.66f));
                    ProceduralAudio.Instance?.PlayUnlock();
                    GameManager.Instance.ShowToast(unlockMessage);
                    break;
                }
            }
        }
    }

    public class MagneticOrb : MonoBehaviour
    {
        public string linkId;
        public LinkColor color;
        public Vector3 socketPos;
        public string unlockMessage;
        public bool solved;

        private ChibiCharacterController _carrier;

        private void Update()
        {
            if (solved || GameManager.Instance == null) return;
            if (_carrier == null)
            {
                foreach (var ch in GameManager.Instance.Characters)
                {
                    if (ch != null && Vector3.Distance(ch.transform.position + Vector3.up, transform.position) < 1.8f)
                    {
                        _carrier = ch;
                        ProceduralAudio.Instance?.PlayStar();
                        GameManager.Instance.ShowToast("Energy Orb tethered! Escort it into the glowing Socket!");
                        break;
                    }
                }
            }
            else
            {
                Vector3 desired = _carrier.transform.position - _carrier.transform.forward * 1.15f + Vector3.up * (1.25f + Mathf.Sin(Time.time * 4f) * 0.14f);
                transform.position = Vector3.Lerp(transform.position, desired, Mathf.Min(1f, Time.deltaTime * 6.5f));
                if (Vector3.Distance(transform.position, socketPos + Vector3.up) < 1.85f)
                {
                    solved = true;
                    _carrier = null;
                    transform.position = socketPos + Vector3.up * 1.15f;
                    LinkStateManager.Instance.SetLink(linkId, true, color);
                    ProceduralAudio.Instance?.PlayUnlock();
                    GameManager.Instance.ShowToast(unlockMessage);
                }
            }
        }
    }

    public class BouncePad : MonoBehaviour
    {
        public float launchVelocity = 15.5f;

        private void Update()
        {
            if (GameManager.Instance == null) return;
            foreach (var ch in GameManager.Instance.Characters)
            {
                if (ch == null) continue;
                Vector3 d = ch.transform.position - transform.position;
                if (new Vector2(d.x, d.z).magnitude < 1.35f && Mathf.Abs(d.y) < 1.1f && ch.VerticalVelocity <= 2f)
                {
                    ch.Launch(launchVelocity);
                    ProceduralAudio.Instance?.PlayJump();
                }
            }
        }
    }

    public class HazardBumper : MonoBehaviour
    {
        public float patrolAmplitude = 3.2f;
        public float patrolSpeed = 2.1f;
        public float stunTimer;

        private Vector3 _origin;

        private void Start() => _origin = transform.position;

        private void Update()
        {
            if (stunTimer > 0f)
            {
                stunTimer = Mathf.Max(0f, stunTimer - Time.deltaTime);
                return;
            }
            float off = Mathf.Sin(Time.time * patrolSpeed) * patrolAmplitude;
            transform.position = _origin + Vector3.right * off;
            if (GameManager.Instance == null) return;
            foreach (var ch in GameManager.Instance.Characters)
            {
                if (ch != null && Vector3.Distance(ch.transform.position, transform.position) < 1.25f)
                {
                    GameManager.Instance.OnPlayerHit(ch, "Bumped by biome guardian!");
                }
            }
        }
    }

    public class InteractiveCritter : MonoBehaviour
    {
        public BiomeId biome;
        public bool befriended;
        private Vector3 _homePos;
        private float _happyTimer;

        private void Start() => _homePos = transform.position;

        private void Update()
        {
            if (_happyTimer > 0f)
            {
                _happyTimer = Mathf.Max(0f, _happyTimer - Time.deltaTime);
                transform.position = _homePos + Vector3.up * Mathf.Abs(Mathf.Sin(Time.time * 12f) * 0.45f);
                transform.Rotate(Vector3.up, 280f * Time.deltaTime);
            }
            else
            {
                transform.position = _homePos + Vector3.up * (Mathf.Sin(Time.time * 2.5f) * 0.08f);
            }
        }

        public void Pet(ChibiCharacterController ch)
        {
            _happyTimer = 1.6f;
            var theme = GameConfig.Biomes[biome];
            ProceduralAudio.Instance?.PlayCritter();
            if (!befriended)
            {
                befriended = true;
                GameManager.Instance.AnimalsBefriended++;
                if (biome == BiomeId.Desert) GameManager.Instance.AddStar(1);
                ch.ApplyBiomeBlessing(biome);
                GameManager.Instance.ShowToast($"Befriended {theme.animalName}! ({theme.animalPower})");
            }
            else
            {
                ch.ApplyBiomeBlessing(biome);
                GameManager.Instance.ShowToast($"{theme.animalName} hops happily beside you! Blessing refreshed!");
            }
        }
    }

    public class CollectibleStar : MonoBehaviour
    {
        private bool _collected;
        private Vector3 _basePos;

        private void Start() => _basePos = transform.position;

        private void Update()
        {
            if (_collected || GameManager.Instance == null) return;
            transform.position = _basePos + Vector3.up * (Mathf.Sin(Time.time * 3.2f + _basePos.z) * 0.18f);
            transform.Rotate(Vector3.up, 120f * Time.deltaTime);
            foreach (var ch in GameManager.Instance.Characters)
            {
                if (ch != null && Vector3.Distance(ch.transform.position + Vector3.up, transform.position) < 1.35f)
                {
                    _collected = true;
                    gameObject.SetActive(false);
                    GameManager.Instance.AddStar(1);
                    ProceduralAudio.Instance?.PlayStar();
                    break;
                }
            }
        }
    }

    public class WarpPortal : MonoBehaviour
    {
        public Vector3 destination;
        public string message;
        private float _cd;

        private void Update()
        {
            if (_cd > 0f) _cd -= Time.deltaTime;
            if (GameManager.Instance == null) return;
            foreach (var ch in GameManager.Instance.Characters)
            {
                if (ch != null && _cd <= 0f && Vector3.Distance(ch.transform.position, transform.position) < 1.85f)
                {
                    _cd = 1.2f;
                    ch.Teleport(destination);
                    ProceduralAudio.Instance?.PlayUnlock();
                    GameManager.Instance.ShowToast(message);
                }
            }
        }
    }
}
