using UnityEngine;

namespace ChibiSkybound
{
    [RequireComponent(typeof(CharacterController))]
    public class ChibiCharacterController : MonoBehaviour
    {
        public bool isGirl;
        public BiomeId homeBiome;
        public Vector3 spawnPoint;
        public Vector3 lastSafePos;

        public bool isAnchored;
        public float dashCooldown;
        public float dashTimer;
        public float invulnTimer;
        public float speedBuff;
        public float jumpBuff;
        public float emoteTimer;

        private CharacterController _cc;
        private Vector3 _vel;
        private int _jumpsLeft = 2;
        private float _coyoteTimer;
        private Transform _visualRoot;
        private Transform _shadowDisc;
        private Renderer _shadowRend;
        private CoopLift _standingLift;

        public float VerticalVelocity => _vel.y;
        public bool IsGrounded => _cc != null && _cc.isGrounded;
        public bool IsOverTrap { get; private set; }
        public Vector3 HandWorldPos => transform.position + Vector3.up * 0.95f + transform.right * (isGirl ? 0.35f : -0.35f);

        public void Initialize(bool girl, BiomeId biome, Vector3 spawn)
        {
            isGirl = girl;
            homeBiome = biome;
            spawnPoint = spawn;
            lastSafePos = spawn;

            _cc = GetComponent<CharacterController>();
            _cc.height = 1.72f;
            _cc.radius = 0.38f;
            _cc.center = new Vector3(0f, 0.86f, 0f);
            _cc.stepOffset = 0.68f; // Smooth auto-step stairs!
            _cc.slopeLimit = 50f;

            // Load sculpted 3D Chibi hero mesh or stylized fallback
            var visual = new GameObject("Visual");
            visual.transform.SetParent(transform, false);
            _visualRoot = visual.transform;

            var loaded = ChibiAssetLoader.LoadHero(girl ? "girl" : "boy");
            if (loaded != null)
            {
                var mf = visual.AddComponent<MeshFilter>();
                var mr = visual.AddComponent<MeshRenderer>();
                mf.sharedMesh = loaded.mesh;
                mr.sharedMaterial = loaded.material;
                visual.transform.localScale = Vector3.one * 1.0f;
            }
            else
            {
                var cap = GameObject.CreatePrimitive(PrimitiveType.Capsule);
                Destroy(cap.GetComponent<Collider>());
                cap.transform.SetParent(_visualRoot, false);
                cap.transform.localPosition = new Vector3(0f, 0.9f, 0f);
                cap.GetComponent<Renderer>().material = ChibiAssetLoader.CreateTerrainMaterial(
                    girl ? GameConfig.GetLinkColor(LinkColor.Pink) : GameConfig.GetLinkColor(LinkColor.Blue), false, 0.014f);
            }

            // Always-visible mid-air drop shadow disc (turns crimson over lethal pits!)
            var shadow = GameObject.CreatePrimitive(PrimitiveType.Cylinder);
            Destroy(shadow.GetComponent<Collider>());
            shadow.name = "DropShadow";
            shadow.transform.localScale = new Vector3(0.9f, 0.02f, 0.9f);
            _shadowDisc = shadow.transform;
            _shadowRend = shadow.GetComponent<Renderer>();
            _shadowRend.material = ChibiAssetLoader.CreateTerrainMaterial(new Color(0.08f, 0.10f, 0.16f, 0.55f), false, 0f, 1f);

            Teleport(spawn);
        }

        public void Teleport(Vector3 pos)
        {
            if (_cc != null) _cc.enabled = false;
            transform.position = pos;
            _vel = Vector3.zero;
            if (_cc != null) _cc.enabled = true;
            invulnTimer = Mathf.Max(invulnTimer, 1.4f);
        }

        public void Respawn()
        {
            Teleport(spawnPoint + Vector3.up * 0.5f);
            isAnchored = false;
            _jumpsLeft = 2;
        }

        public void Launch(float vy)
        {
            isAnchored = false;
            _vel.y = vy;
            _jumpsLeft = 1;
        }

        public void ApplyBiomeBlessing(BiomeId b)
        {
            if (b == BiomeId.Forest) speedBuff = Mathf.Max(speedBuff, 11f);
            else if (b == BiomeId.Ocean) jumpBuff = Mathf.Max(jumpBuff, 12f);
            else speedBuff = Mathf.Max(speedBuff, 7f);
        }

        public void TriggerRoleAbility(ChibiCharacterController partner, SpringArmCamera cam)
        {
            if (isGirl)
            {
                if (dashCooldown > 0f) return;
                bool superBoost = partner != null && partner.isAnchored;
                float spd = superBoost ? 17.5f : 13.0f;
                Vector3 fwd = transform.forward;
                _vel = new Vector3(fwd.x * spd, Mathf.Max(_vel.y, superBoost ? 6.2f : 3.6f), fwd.z * spd);
                dashTimer = superBoost ? 0.30f : 0.22f;
                dashCooldown = 1.5f;
                if (partner != null) partner.speedBuff = Mathf.Max(partner.speedBuff, 3.2f); // Live kinetic synergy!
                cam?.AddFovKick(superBoost ? 7.5f : 5.0f);
                ProceduralAudio.Instance?.PlayDash();
                GameManager.Instance.TriggerRedStringPulse(GameConfig.GetLinkColor(LinkColor.Pink));
                if (superBoost) GameManager.Instance.ShowToast("SUPER SLINGSHOT! (Boy Anchored)");
            }
            else
            {
                if (!isAnchored && !IsGrounded)
                {
                    GameManager.Instance.ShowToast("Land on solid ground to plant Heavy Anchor!");
                    return;
                }
                isAnchored = !isAnchored;
                if (isAnchored)
                {
                    _vel.x = 0f; _vel.z = 0f;
                    ProceduralAudio.Instance?.PlayAnchor();
                    GameManager.Instance.TriggerRedStringPulse(GameConfig.GetLinkColor(LinkColor.Blue));
                    // Anchor Slam shockwave stuns nearby biome guardians!
                    foreach (var bp in FindObjectsOfType<HazardBumper>())
                    {
                        if (Vector3.Distance(transform.position, bp.transform.position) < 3.4f)
                            bp.stunTimer = 3.8f;
                    }
                    GameManager.Instance.ShowToast("Boy Anchored! (Girl gets Tether Uplift + Super Slingshot! F/Space to release)");
                }
                else
                {
                    GameManager.Instance.ShowToast("Boy Anchor Released");
                }
            }
        }

        public void Step(float dt, Vector2 moveInput, bool jumpPressed, bool sprintHeld, float camYawRad, ChibiCharacterController partner)
        {
            if (dashCooldown > 0f) dashCooldown = Mathf.Max(0f, dashCooldown - dt);
            if (dashTimer > 0f) dashTimer = Mathf.Max(0f, dashTimer - dt);
            if (invulnTimer > 0f) invulnTimer = Mathf.Max(0f, invulnTimer - dt);
            if (speedBuff > 0f) speedBuff = Mathf.Max(0f, speedBuff - dt);
            if (jumpBuff > 0f) jumpBuff = Mathf.Max(0f, jumpBuff - dt);
            if (emoteTimer > 0f) emoteTimer = Mathf.Max(0f, emoteTimer - dt);

            // Real-time kinetic synergy: anchored Boy gives Girl continuous Tether Uplift!
            if (isGirl && partner != null && partner.isAnchored)
                jumpBuff = Mathf.Max(jumpBuff, 0.35f);

            // Carry character smoothly with powered auto-cycling Co-op Lift
            if (_standingLift != null && _standingLift.Delta.sqrMagnitude > 0f)
            {
                _cc.Move(_standingLift.Delta);
            }

            if (jumpPressed && isAnchored) isAnchored = false;

            // Camera-relative horizontal movement
            Vector3 camFwd = new Vector3(Mathf.Sin(camYawRad), 0f, Mathf.Cos(camYawRad));
            Vector3 camRight = new Vector3(camFwd.z, 0f, -camFwd.x);
            Vector3 desired = camFwd * moveInput.y + camRight * moveInput.x;
            if (desired.sqrMagnitude > 1f) desired.Normalize();

            float baseSpeed = (sprintHeld ? 10.6f : 7.6f) * (speedBuff > 0f ? 1.24f : 1f);
            if (isAnchored)
            {
                _vel.x = 0f; _vel.z = 0f;
            }
            else if (dashTimer <= 0f)
            {
                float accel = IsGrounded ? 16f : 8f;
                _vel.x = Mathf.Lerp(_vel.x, desired.x * baseSpeed, Mathf.Min(1f, accel * dt));
                _vel.z = Mathf.Lerp(_vel.z, desired.z * baseSpeed, Mathf.Min(1f, accel * dt));
                if (desired.sqrMagnitude > 0.04f)
                {
                    Quaternion targetRot = Quaternion.LookRotation(desired, Vector3.up);
                    transform.rotation = Quaternion.Slerp(transform.rotation, targetRot, Mathf.Min(1f, 14f * dt));
                }
            }

            if (IsGrounded)
            {
                _coyoteTimer = 0.14f;
                _jumpsLeft = 2;
                if (_vel.y < 0f) _vel.y = -2.2f;
                lastSafePos = transform.position;
            }
            else
            {
                _coyoteTimer = Mathf.Max(0f, _coyoteTimer - dt);
            }

            if (jumpPressed && (_coyoteTimer > 0f || _jumpsLeft > 0))
            {
                float jumpMul = jumpBuff > 0f ? 1.20f : 1.0f;
                _vel.y = (_coyoteTimer > 0f ? 10.8f : 9.6f) * jumpMul;
                _coyoteTimer = 0f;
                _jumpsLeft = Mathf.Max(0, _jumpsLeft - 1);
                ProceduralAudio.Instance?.PlayJump();
            }

            _vel.y = Mathf.Max(-28f, _vel.y - 26f * dt);
            _cc.Move(_vel * dt);

            // Detect standing lift & update always-visible drop shadow
            _standingLift = null;
            if (Physics.Raycast(transform.position + Vector3.up * 0.4f, Vector3.down, out RaycastHit hit, 35f))
            {
                if (IsGrounded) _standingLift = hit.collider.GetComponentInParent<CoopLift>();
                bool hitTrap = hit.collider.gameObject.name.StartsWith("TrapFloor");
                IsOverTrap = !IsGrounded && hitTrap;
                if (_shadowDisc != null)
                {
                    _shadowDisc.position = hit.point + Vector3.up * 0.03f;
                    float h = Mathf.Max(0f, transform.position.y - hit.point.y);
                    float s = Mathf.Max(0.35f, 0.92f - h * 0.04f);
                    _shadowDisc.localScale = new Vector3(s, 0.02f, s);
                    _shadowRend.material.SetColor("_Color", IsOverTrap ? new Color(1f, 0.25f, 0.22f, 0.85f) : new Color(0.08f, 0.10f, 0.16f, 0.45f));
                }
            }

            // Cute procedural run bounce & emote cheer animation
            if (_visualRoot != null)
            {
                float hSpd = new Vector2(_vel.x, _vel.z).magnitude;
                float hop = (IsGrounded && hSpd > 0.6f) ? Mathf.Abs(Mathf.Sin(Time.time * 12f)) * 0.12f : 0f;
                float spin = emoteTimer > 0f ? (1f - emoteTimer) * 360f : 0f;
                _visualRoot.localPosition = Vector3.up * hop;
                _visualRoot.localRotation = Quaternion.Euler(0f, spin, 0f);
            }

            // Trap fall check
            if (transform.position.y < spawnPoint.y - 11.5f)
            {
                GameManager.Instance.OnPlayerFall(this);
            }
        }
    }
}
