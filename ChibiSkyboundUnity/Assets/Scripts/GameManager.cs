using UnityEngine;

namespace ChibiSkybound
{
    /// <summary>
    /// Self-bootstrapping Unity GameManager: opens straight into playable Chibi Skybound Co-op
    /// with Cozy/Arcade Mode, Chapter Selector, Live PiP Partner Peek (Hold V), Wave/High-Five Emote (E),
    /// Playful Red String Tug / Rescue (G), Pettable Biome Animals (T), and zero-overlap HUD!
    /// </summary>
    public class GameManager : MonoBehaviour
    {
        public static GameManager Instance { get; private set; }

        public ChibiCharacterController Girl { get; private set; }
        public ChibiCharacterController Boy  { get; private set; }
        public ChibiCharacterController[] Characters => new[] { Girl, Boy };

        public GameMode Mode { get; private set; } = GameMode.Cozy;
        public int CurrentChapterIdx { get; private set; }
        public int Hearts { get; private set; } = GameConfig.MaxHearts;
        public int StarsCollected { get; private set; }
        public int AnimalsBefriended { get; set; }

        private WindingLevelBuilder _builder;
        private RedStringRenderer _redString;
        private SpringArmCamera _cam;
        private bool _activeIsGirl = true;
        private bool _showMenu;
        private bool _won;
        private float _elapsed;
        private float _timeLeft = 1800f;
        private float _pipTimer;
        private string _pipLabel = "";
        private string _toastMsg = "";
        private float _toastTimer;
        private string _contextPrompt = "";

        [RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.AfterSceneLoad)]
        private static void Bootstrap()
        {
            if (FindObjectOfType<GameManager>() != null) return;
            var go = new GameObject("ChibiSkybound_GameManager");
            go.AddComponent<LinkStateManager>();
            go.AddComponent<ProceduralAudio>();
            go.AddComponent<WindingLevelBuilder>();
            go.AddComponent<GameManager>();
        }

        private void Start()
        {
            Instance = this;
            _builder = GetComponent<WindingLevelBuilder>();

            var strGo = new GameObject("RedStringOfFate");
            _redString = strGo.AddComponent<RedStringRenderer>();

            var mainCam = Camera.main;
            if (mainCam == null)
            {
                var cGo = new GameObject("Main Camera");
                mainCam = cGo.AddComponent<Camera>();
                cGo.tag = "MainCamera";
            }
            _cam = mainCam.gameObject.AddComponent<SpringArmCamera>();
            _cam.Initialize(mainCam);

            LinkStateManager.Instance.OnLinkUnlocked += (lid, col) =>
            {
                TriggerRedStringPulse(GameConfig.GetLinkColor(col));
                TriggerPipPeek("Partner unlocked a path!", 2.5f);
            };

            LoadChapter(0);
        }

        public void LoadChapter(int idx)
        {
            CurrentChapterIdx = ((idx % GameConfig.Chapters.Length) + GameConfig.Chapters.Length) % GameConfig.Chapters.Length;
            var cfg = GameConfig.Chapters[CurrentChapterIdx];
            LinkStateManager.Instance.ClearAll();

            _builder.BuildChapter(cfg, out Vector3 gSpawn, out Vector3 bSpawn);
            if (Girl != null) Destroy(Girl.gameObject);
            if (Boy  != null) Destroy(Boy.gameObject);

            var gGo = new GameObject("Girl_Spark");
            Girl = gGo.AddComponent<ChibiCharacterController>();
            Girl.Initialize(true, cfg.girlBiome, gSpawn);

            var bGo = new GameObject("Boy_Anchor");
            Boy = bGo.AddComponent<ChibiCharacterController>();
            Boy.Initialize(false, cfg.boyBiome, bSpawn);

            Hearts = GameConfig.MaxHearts;
            StarsCollected = 0;
            AnimalsBefriended = 0;
            _elapsed = 0f;
            _timeLeft = cfg.timeLimit;
            _won = false;
            _activeIsGirl = true;
            _cam.SnapTo(Girl.transform.position);
            ShowToast($"Loaded {cfg.title} ({Mode} Mode)");
        }

        public void AddStar(int n) => StarsCollected += n;
        public void ShowToast(string msg) { _toastMsg = msg; _toastTimer = 2.8f; }
        public void TriggerRedStringPulse(Color col) => _redString?.TriggerPulse(col);
        public void TriggerPipPeek(string label, float dur = 2.5f) { _pipLabel = label; _pipTimer = Mathf.Max(_pipTimer, dur); }

        public bool IsReunited => Girl != null && Boy != null && Mathf.Abs(Girl.transform.position.x - Boy.transform.position.x) < 55f;

        public void OnPlayerFall(ChibiCharacterController ch)
        {
            ProceduralAudio.Instance?.PlayHurt();
            _cam?.AddShake(0.32f);
            if (Mode == GameMode.Cozy)
            {
                ch.Respawn();
                ShowToast($"Cozy Respawn — {(ch.isGirl ? "Girl" : "Boy")} hopped back to safety!");
            }
            else
            {
                Hearts = Mathf.Max(0, Hearts - 1);
                ch.Respawn();
                if (Hearts <= 0)
                {
                    Hearts = GameConfig.MaxHearts;
                    _timeLeft = Mathf.Max(30f, _timeLeft - 45f);
                    ShowToast("Out of Hearts! Resumed at Checkpoint (-45s)");
                }
            }
        }

        public void OnPlayerHit(ChibiCharacterController ch, string cause)
        {
            if (ch.invulnTimer > 0f) return;
            ch.invulnTimer = 1.6f;
            ProceduralAudio.Instance?.PlayHurt();
            _cam?.AddShake(0.28f);
            if (Mode == GameMode.Arcade) Hearts = Mathf.Max(1, Hearts - 1);
            ShowToast(cause);
        }

        private void Update()
        {
            float dt = Mathf.Min(0.05f, Time.deltaTime);
            if (_toastTimer > 0f) _toastTimer = Mathf.Max(0f, _toastTimer - dt);
            if (_pipTimer > 0f) _pipTimer = Mathf.Max(0f, _pipTimer - dt);

            if (Input.GetKeyDown(KeyCode.Escape)) _showMenu = !_showMenu;
            if (Input.GetKeyDown(KeyCode.Tab))
            {
                _activeIsGirl = !_activeIsGirl;
                var next = _activeIsGirl ? Girl : Boy;
                if (!IsReunited) _cam.SnapTo(next.transform.position);
                ShowToast(_activeIsGirl ? "Swapped to Girl (F: Slingshot Dash)" : "Swapped to Boy (F: Heavy Anchor)");
            }
            if (Input.GetKeyDown(KeyCode.R)) LoadChapter(CurrentChapterIdx);

            var active  = _activeIsGirl ? Girl : Boy;
            var partner = _activeIsGirl ? Boy  : Girl;

            if (Input.GetKeyDown(KeyCode.F)) active.TriggerRoleAbility(partner, _cam);
            if (Input.GetKeyDown(KeyCode.T)) TryPetNearbyCritter(active);
            if (Input.GetKeyDown(KeyCode.E)) TriggerEmoteOrHighFive(active, partner);
            if (Input.GetKeyDown(KeyCode.G)) TriggerRescueOrTug(active, partner);

            Vector2 move = new Vector2(Input.GetAxisRaw("Horizontal"), Input.GetAxisRaw("Vertical"));
            bool jump = Input.GetKeyDown(KeyCode.Space);
            bool sprint = Input.GetKey(KeyCode.LeftShift) || Input.GetKey(KeyCode.RightShift);

            active.Step(dt, move, jump, sprint, _cam.YawRad, partner);
            partner.Step(dt, Vector2.zero, false, false, _cam.YawRad, active);

            var cfg = GameConfig.Chapters[CurrentChapterIdx];
            bool reunited = IsReunited;
            BiomeId activeBiome  = reunited ? cfg.endBiome : active.homeBiome;
            BiomeId partnerBiome = reunited ? cfg.endBiome : partner.homeBiome;

            if (!_won)
            {
                if (Mode == GameMode.Cozy) _elapsed += dt;
                else _timeLeft = Mathf.Max(0f, _timeLeft - dt);

                if (reunited && Vector3.Distance(Girl.transform.position, _builder.GoalPosition) < 3.5f &&
                    Vector3.Distance(Boy.transform.position, _builder.GoalPosition) < 3.5f)
                {
                    _won = true;
                    ProceduralAudio.Instance?.PlayWin();
                    ShowToast($"CHAPTER CLEARED! {cfg.title} — Press R or open Menu for next chapter!");
                }
            }

            bool showPip = Input.GetKey(KeyCode.V) || _pipTimer > 0f;
            _cam.StepCamera(dt, active, partner, reunited, showPip, GameConfig.Biomes[activeBiome], GameConfig.Biomes[partnerBiome]);
            _redString.UpdateString(Girl, Boy, reunited, active, dt);
            ProceduralAudio.Instance?.TickMusic(dt, activeBiome, reunited, !_won);
            UpdateContextPrompt(active);
        }

        private void TryPetNearbyCritter(ChibiCharacterController ch)
        {
            foreach (var cr in FindObjectsOfType<InteractiveCritter>())
            {
                if (Vector3.Distance(ch.transform.position, cr.transform.position) < 3.8f)
                {
                    cr.Pet(ch);
                    return;
                }
            }
        }

        private void TriggerEmoteOrHighFive(ChibiCharacterController ch, ChibiCharacterController partner)
        {
            ch.emoteTimer = 1.0f;
            if (IsReunited && Vector3.Distance(ch.transform.position, partner.transform.position) < 3.0f)
            {
                partner.emoteTimer = 1.0f;
                AddStar(2);
                ProceduralAudio.Instance?.PlayWin();
                ShowToast("Synchronized High-Five! (+2 Bonus Stars)");
            }
            else
            {
                ProceduralAudio.Instance?.PlayCritter();
                TriggerRedStringPulse(GameConfig.GetLinkColor(ch.isGirl ? LinkColor.Pink : LinkColor.Blue));
                ShowToast($"{(ch.isGirl ? "Girl" : "Boy")} waved across the Red String! (Hold V to Peek Partner)");
            }
        }

        private void TriggerRescueOrTug(ChibiCharacterController ch, ChibiCharacterController partner)
        {
            if (partner.IsOverTrap && ch.IsGrounded)
            {
                partner.Teleport(partner.lastSafePos + Vector3.up * 1.2f);
                ProceduralAudio.Instance?.PlayUnlock();
                ShowToast($"Clutch Tether Rescue! {(partner.isGirl ? "Girl" : "Boy")} saved!");
            }
            else
            {
                partner.Launch(4.8f);
                TriggerRedStringPulse(GameConfig.GetLinkColor(ch.isGirl ? LinkColor.Pink : LinkColor.Blue));
                ShowToast($"{(ch.isGirl ? "Girl" : "Boy")} playfully tugged the Red String!");
            }
        }

        private void UpdateContextPrompt(ChibiCharacterController ch)
        {
            _contextPrompt = "";
            foreach (var cr in FindObjectsOfType<InteractiveCritter>())
            {
                if (Vector3.Distance(ch.transform.position, cr.transform.position) < 3.8f)
                {
                    _contextPrompt = $"Press [T] to Pet {GameConfig.Biomes[cr.biome].animalName}";
                    return;
                }
            }
            foreach (var g in FindObjectsOfType<CoopGate>())
            {
                if (g.IsLocked && Vector3.Distance(ch.transform.position, g.transform.position) < 5.5f)
                {
                    string who = g.color == LinkColor.Pink ? "Girl (Pink Mark)" : "Boy (Blue Mark)";
                    _contextPrompt = $"Teammate Mark: Ask {who} to unlock this {(g.isSideGate ? "Side Shortcut Vault" : "Gate")}!";
                    return;
                }
            }
        }

        private void OnGUI()
        {
            var boxStyle = new GUIStyle(GUI.skin.box) { fontSize = 13, alignment = TextAnchor.MiddleCenter };
            boxStyle.normal.textColor = Color.white;

            // Top-Left Vitals Pill
            var cfg = GameConfig.Chapters[CurrentChapterIdx];
            string vitals = $"{cfg.title}  |  {(Mode == GameMode.Cozy ? "Cozy Mode" : $"Hearts: {Hearts}/5")}  |  Stars: {StarsCollected}/{_builder.TotalStars}  |  Time: {(Mode == GameMode.Cozy ? _elapsed : _timeLeft):0.0}s";
            GUI.Box(new Rect(14, 12, 540, 32), vitals, boxStyle);

            // Top-Right Controls & Menu Toggle
            string role = _activeIsGirl ? "Girl (F: Dash)" : (Boy.isAnchored ? "Boy (ANCHORED - F/Space)" : "Boy (F: Anchor)");
            GUI.Box(new Rect(Screen.width - 370, 12, 260, 32), role, boxStyle);
            if (GUI.Button(new Rect(Screen.width - 102, 12, 88, 32), _showMenu ? "Close" : "Menu (Esc)"))
                _showMenu = !_showMenu;

            // Toast Banner
            if (_toastTimer > 0f && !string.IsNullOrEmpty(_toastMsg))
                GUI.Box(new Rect(Screen.width * 0.5f - 280, 52, 560, 30), _toastMsg, boxStyle);

            // Contextual Prompt (Pet Animal / Teammate-Help Mark)
            if (!string.IsNullOrEmpty(_contextPrompt))
                GUI.Box(new Rect(Screen.width * 0.5f - 240, Screen.height - 86, 480, 32), _contextPrompt, boxStyle);

            // Bottom Controls Strip
            GUI.Box(new Rect(Screen.width * 0.5f - 340, Screen.height - 44, 680, 30),
                "WASD Move | Shift Sprint | Space 2x Jump | Tab Swap | F Dash/Anchor | G Rescue/Tug | E Wave | T Pet | Hold V Partner Peek", boxStyle);

            // Live PiP Partner Peek Frame Label
            if ((Input.GetKey(KeyCode.V) || _pipTimer > 0f) && !IsReunited)
            {
                float pw = Screen.width * 0.26f, ph = Screen.height * 0.26f;
                float px = Screen.width * 0.72f, py = Screen.height * (1f - 0.08f - 0.26f);
                string lbl = (_pipTimer > 0f && !string.IsNullOrEmpty(_pipLabel)) ? _pipLabel : (_activeIsGirl ? "Boy's Realm (Hold V)" : "Girl's Realm (Hold V)");
                GUI.Box(new Rect(px, py, pw, 26), lbl, boxStyle);
            }

            // Collapsible Settings & Chapter Menu Drawer
            if (_showMenu)
            {
                GUILayout.BeginArea(new Rect(Screen.width - 270, 52, 256, 260), GUI.skin.box);
                GUILayout.Label("Chapters & Settings");
                for (int i = 0; i < GameConfig.Chapters.Length; i++)
                {
                    if (GUILayout.Button(GameConfig.Chapters[i].title)) { LoadChapter(i); _showMenu = false; }
                }
                if (GUILayout.Button(Mode == GameMode.Cozy ? "Mode: Cozy Co-op (Switch to Arcade)" : "Mode: Arcade (Switch to Cozy)"))
                    Mode = Mode == GameMode.Cozy ? GameMode.Arcade : GameMode.Cozy;
                if (GUILayout.Button(ProceduralAudio.Instance.Muted ? "Audio: Muted" : "Audio: On"))
                    ProceduralAudio.Instance.Muted = !ProceduralAudio.Instance.Muted;
                if (GUILayout.Button("Restart Chapter (R)")) { LoadChapter(CurrentChapterIdx); _showMenu = false; }
                GUILayout.EndArea();
            }
        }
    }
}
