using UnityEngine;

namespace ChibiSkybound
{
    /// <summary>
    /// Renders the magical Red String of Fate between Girl & Boy when reunited,
    /// a fading unseen-realm thread when separated, and a glowing traveling telemetry pulse!
    /// </summary>
    [RequireComponent(typeof(LineRenderer))]
    public class RedStringRenderer : MonoBehaviour
    {
        private LineRenderer _lr;
        private Transform _pulseOrb;
        private Renderer _pulseRend;
        private float _pulseT;
        private Color _pulseCol = new Color(1f, 0.85f, 0.30f);

        private const int Segments = 28;

        private void Awake()
        {
            _lr = GetComponent<LineRenderer>();
            _lr.positionCount = Segments + 1;
            _lr.startWidth = 0.06f;
            _lr.endWidth = 0.06f;
            _lr.useWorldSpace = true;
            _lr.material = ChibiAssetLoader.CreateTerrainMaterial(new Color(0.98f, 0.14f, 0.24f), false, 0f, 0.9f);

            var orb = GameObject.CreatePrimitive(PrimitiveType.Sphere);
            Destroy(orb.GetComponent<Collider>());
            orb.name = "RedStringPulse";
            orb.transform.localScale = Vector3.one * 0.35f;
            _pulseOrb = orb.transform;
            _pulseRend = orb.GetComponent<Renderer>();
            _pulseRend.material = ChibiAssetLoader.CreateTerrainMaterial(_pulseCol, false, 0f, 1f);
            orb.SetActive(false);
        }

        public void TriggerPulse(Color col)
        {
            _pulseT = 1.0f;
            _pulseCol = col;
            if (_pulseRend != null) _pulseRend.material.SetColor("_Color", col);
        }

        public void UpdateString(ChibiCharacterController girl, ChibiCharacterController boy, bool reunited, ChibiCharacterController activeChar, float dt)
        {
            if (girl == null || boy == null) return;
            if (_pulseT > 0f) _pulseT = Mathf.Max(0f, _pulseT - dt * 1.15f);

            Vector3 a, b;
            if (reunited)
            {
                a = girl.HandWorldPos;
                b = boy.HandWorldPos;
            }
            else
            {
                var vis = activeChar != null ? activeChar : girl;
                var other = vis == girl ? boy : girl;
                a = vis.HandWorldPos;
                float dirX = vis.isGirl ? 1f : -1f;
                float relZ = Mathf.Clamp((other.transform.position.z - vis.transform.position.z) * 0.25f, -4f, 4f);
                b = a + new Vector3(dirX * 6.5f, -0.2f, relZ);
            }

            float dist = Vector3.Distance(a, b);
            float sag = Mathf.Min(1.1f, dist * 0.065f);
            for (int i = 0; i <= Segments; i++)
            {
                float t = i / (float)Segments;
                float arch = Mathf.Sin(Mathf.PI * t);
                float breeze = Mathf.Sin(Time.time * 3.2f - t * 5f) * 0.06f * arch;
                Vector3 p = Vector3.Lerp(a, b, t) + new Vector3(0f, -arch * sag, breeze);
                _lr.SetPosition(i, p);
            }

            if (_pulseOrb != null)
            {
                bool show = _pulseT > 0.02f;
                _pulseOrb.gameObject.SetActive(show);
                if (show)
                {
                    int idx = Mathf.Clamp(Mathf.RoundToInt(_pulseT * Segments), 0, Segments);
                    _pulseOrb.position = _lr.GetPosition(idx);
                }
            }
        }
    }
}
