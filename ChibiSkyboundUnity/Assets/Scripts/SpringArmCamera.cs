using UnityEngine;

namespace ChibiSkybound
{
    /// <summary>
    /// Smooth third-person spring-arm camera with anti-head-clip pitch lift, dynamic Dash FOV kick,
    /// and a live secondary WebGL/Unity Picture-in-Picture (PiP) "Partner Peek" camera!
    /// </summary>
    public class SpringArmCamera : MonoBehaviour
    {
        public float yawDeg = 180f;
        public float pitchDeg = 18f;
        public float distance = 11.5f;

        private Camera _mainCam;
        private Camera _pipCam;
        private Material _skyMat;
        private BiomeId _lastSkyBiome = (BiomeId)(-1);
        private float _fovKick;
        private float _pitchLift;
        private float _shake;
        private Vector3 _smoothTarget;
        private bool _initialized;

        public float YawRad => yawDeg * Mathf.Deg2Rad;

        public void Initialize(Camera mainCamera)
        {
            _mainCam = mainCamera;
            _mainCam.farClipPlane = 320f;
            _mainCam.nearClipPlane = 0.15f;

            // Enable rich atmospheric Skybound fog & trilight ambient lighting
            RenderSettings.fog = true;
            RenderSettings.fogMode = FogMode.Linear;
            RenderSettings.fogStartDistance = 42f;
            RenderSettings.fogEndDistance = 175f;
            RenderSettings.ambientMode = UnityEngine.Rendering.AmbientMode.Trilight;
            RenderSettings.ambientSkyColor = new Color(0.68f, 0.82f, 0.98f);
            RenderSettings.ambientEquatorColor = new Color(0.86f, 0.84f, 0.78f);
            RenderSettings.ambientGroundColor = new Color(0.36f, 0.40f, 0.48f);

            var pipGo = new GameObject("PartnerPeekPiPCamera");
            _pipCam = pipGo.AddComponent<Camera>();
            _pipCam.clearFlags = CameraClearFlags.Skybox;
            _pipCam.fieldOfView = 45f;
            _pipCam.nearClipPlane = 0.2f;
            _pipCam.farClipPlane = 240f;
            _pipCam.depth = 5;
            _pipCam.rect = new Rect(0.72f, 0.08f, 0.26f, 0.26f);
            _pipCam.enabled = false;
        }

        public void AddFovKick(float deg) => _fovKick = Mathf.Max(_fovKick, deg);
        public void AddShake(float amt) => _shake = Mathf.Max(_shake, amt);
        public void SnapTo(Vector3 pos) { _smoothTarget = pos + Vector3.up * 1.5f; _initialized = true; }

        public void StepCamera(float dt, ChibiCharacterController focus, ChibiCharacterController partner, bool reunited, bool showPip, BiomeTheme activeTheme, BiomeTheme partnerTheme)
        {
            if (_mainCam == null || focus == null) return;

            if (Input.GetMouseButton(0) || Input.GetMouseButton(1))
            {
                yawDeg += Input.GetAxis("Mouse X") * 4.5f;
                pitchDeg = Mathf.Clamp(pitchDeg - Input.GetAxis("Mouse Y") * 3.2f, 8f, 62f);
            }
            distance = Mathf.Clamp(distance - Input.mouseScrollDelta.y * 0.8f, 6.5f, 18f);

            Vector3 desiredTarget = reunited && partner != null
                ? (focus.transform.position + partner.transform.position) * 0.5f + Vector3.up * 1.6f
                : focus.transform.position + Vector3.up * 1.5f;

            if (!_initialized) { _smoothTarget = desiredTarget; _initialized = true; }
            _smoothTarget = Vector3.Lerp(_smoothTarget, desiredTarget, Mathf.Min(1f, dt * 8.5f));

            // Anti-head-clip spring-arm with smooth crane-over pitch lift
            float effDist = reunited ? Mathf.Max(distance, 13.5f) : distance;
            Quaternion rawRot = Quaternion.Euler(pitchDeg + _pitchLift, yawDeg, 0f);
            Vector3 backDir = rawRot * Vector3.back;
            float wantLift = 0f;
            if (Physics.SphereCast(_smoothTarget, 0.35f, backDir, out RaycastHit hit, effDist))
            {
                effDist = Mathf.Max(4.5f, hit.distance - 0.2f);
                wantLift = Mathf.Clamp((1f - effDist / distance) * 20f, 0f, 22f);
            }
            _pitchLift = Mathf.Lerp(_pitchLift, wantLift, Mathf.Min(1f, dt * 7f));
            _fovKick = Mathf.Max(0f, _fovKick - dt * 14f);
            _shake = Mathf.Max(0f, _shake - dt * 2.2f);

            Quaternion finalRot = Quaternion.Euler(pitchDeg + _pitchLift, yawDeg, 0f);
            Vector3 shakeOff = _shake > 0f ? new Vector3(Mathf.Sin(Time.time * 78f), Mathf.Cos(Time.time * 92f), 0f) * (_shake * 0.35f) : Vector3.zero;
            _mainCam.transform.position = _smoothTarget + finalRot * (Vector3.back * effDist) + shakeOff;
            _mainCam.transform.LookAt(_smoothTarget + shakeOff);
            _mainCam.fieldOfView = 45f + _fovKick;

            if (activeTheme != null)
            {
                if (_skyMat == null || _lastSkyBiome != activeTheme.id)
                {
                    _lastSkyBiome = activeTheme.id;
                    _skyMat = ChibiAssetLoader.CreateSkyMaterial(activeTheme);
                    if (_skyMat != null)
                    {
                        RenderSettings.skybox = _skyMat;
                        _mainCam.clearFlags = CameraClearFlags.Skybox;
                    }
                    else
                    {
                        _mainCam.clearFlags = CameraClearFlags.SolidColor;
                    }
                }
                _mainCam.backgroundColor = Color.Lerp(_mainCam.backgroundColor, activeTheme.skyColor, Mathf.Min(1f, dt * 4f));
                RenderSettings.fogColor = Color.Lerp(RenderSettings.fogColor, activeTheme.fogColor, Mathf.Min(1f, dt * 4f));
            }

            // Live Picture-in-Picture "Partner Peek" secondary camera
            if (_pipCam != null)
            {
                bool activePip = showPip && !reunited && partner != null;
                _pipCam.enabled = activePip;
                if (activePip)
                {
                    Vector3 pTarget = partner.transform.position + Vector3.up * 1.5f;
                    _pipCam.transform.position = pTarget + Quaternion.Euler(22f, yawDeg, 0f) * (Vector3.back * 10.5f);
                    _pipCam.transform.LookAt(pTarget);
                    if (partnerTheme != null) _pipCam.backgroundColor = partnerTheme.skyColor;
                }
            }
        }
    }
}
