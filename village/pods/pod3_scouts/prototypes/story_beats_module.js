/**
 * Chibi Skybound Co-op — Focus A Prototype: Story Beats, Memory Lanterns & Reactive Duo Banter
 * Author: Tala (Pod 3 — Compass Guild, Focus A: Narrative & Environmental Storytelling)
 *
 * Zero-dependency drop-in module aligned 100% with game.js CHAPTER_CONFIGS (ch1–ch4),
 * 12-sector progression (sectorMarks), Dual-Realm Sync Stomp (Sector 4),
 * Mid-Chapter Convergence Trial (Sector 6), Reunion Climax (Sector 12),
 * biome critters, and non-blocking glass-pill HUD architecture (#coop-banner / #pip-frame).
 *
 * Browser usage:  <script src="...story_beats_module.js"></script> -> window.ChibiStoryBeats
 * Node usage:     const StoryBeats = require("./story_beats_module.js");
 * Self-test CLI:  node village/pods/pod3_scouts/prototypes/story_beats_module.js
 */
(function (root, factory) {
  const exported = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = exported;
  }
  if (root && typeof root === "object") {
    root.ChibiStoryBeats = exported;
  }
  if (typeof require === "function" && typeof module === "object" && require.main === module) {
    exported.runSelfTests();
  }
})(typeof globalThis !== "undefined" ? globalThis : (typeof window !== "undefined" ? window : this), function () {
  "use strict";

  // =========================================================================
  // 1. DUO CHARACTER BIBLE (Grounded in the Red String of Fate / Akai Ito)
  // =========================================================================
  const CHARACTERS = Object.freeze({
    girl: Object.freeze({
      key: "girl",
      name: "Hana",
      title: "Spark Mover",
      epithet: "The Wind-Thread Runner",
      roleIcon: "🎀",
      accentHex: "#fb7185",
      linkColor: [1.0, 0.44, 0.64], // matches LINK_COLORS.pink in game.js
      voiceTrait: "Bright, daring, quick to laugh, listens to the hum of the Red String.",
    }),
    boy: Object.freeze({
      key: "boy",
      name: "Ren",
      title: "Heavy Anchor",
      epithet: "The Stone-Knot Guardian",
      roleIcon: "⚓",
      accentHex: "#38bdf8",
      linkColor: [0.32, 0.78, 1.0], // matches LINK_COLORS.blue in game.js
      voiceTrait: "Steady, dryly witty, quietly protective, braces his heels so Hana can soar.",
    }),
    narrator: Object.freeze({
      key: "narrator",
      name: "Sky-Loom Echo",
      title: "Memory Lantern",
      epithet: "Woven Chronicle",
      roleIcon: "🏮",
      accentHex: "#fcd34d",
      linkColor: [1.0, 0.84, 0.24], // matches LINK_COLORS.gold in game.js
      voiceTrait: "Warm, poetic environmental whispers carved into ancient shrine lanterns.",
    }),
  });

  const PRIORITY = Object.freeze({
    AMBIENT: 1,
    REACTIVE_HIGH: 2,
    STORY: 3,
    CRITICAL: 4,
  });

  const KEY_STORY_SECTORS = Object.freeze([1, 4, 6, 9, 12]);

  // =========================================================================
  // 2. FOUR-CHAPTER STORY ARC (Aligned with game.js CHAPTER_CONFIGS ch1–ch4)
  // =========================================================================
  const CHAPTERS = Object.freeze({
    ch1: Object.freeze({
      id: "ch1",
      chapterIndex: 0,
      gameTitle: "1. Forest ⇄ Desert → Oasis",
      storyTitle: "Threads Across the Sun-Rift",
      girlBiome: "forest",
      boyBiome: "desert",
      endBiome: "forest",
      convergeLabel: "Forest Oasis Temple",
      prologue: Object.freeze({
        heading: "Chapter I · Threads Across the Sun-Rift",
        subtitle: "Hana wakes under cherry blossoms. Ren wakes under scorching dunes. Only a crimson thread bridges the unseen divide.",
        lines: Object.freeze([
          { speaker: "girl", text: "Ren?! I'm in a blossom canyon—I can't see you, but the Red String is glowing warm!" },
          { speaker: "boy", text: "Nothing but golden dunes here, Hana. Follow the thread's pull—we'll weave these skies back together." },
        ]),
      }),
      sectorBeats: Object.freeze({
        1: Object.freeze([
          { speaker: "girl", text: "Every switch I flip hums straight down the string. Did a sandstone bridge just rise over there?" },
          { speaker: "boy", text: "Right on cue! You spark the wind, I'll hold the rock. Let's climb." },
        ]),
        4: Object.freeze([
          // Sector 4 is always tIdx === 3 (Descending Vault Spire / Dual-Realm Sync Stomp)
          { speaker: "boy", text: "Twin vault runes ahead—mine won't lock unless yours fires at the same heartbeat." },
          { speaker: "girl", text: "Count of three across two worlds? Easy. Stomp when the thread pulses gold!" },
        ]),
        6: Object.freeze([
          // Sector 6 connects directly to the Mid-Chapter Convergence Trial ("Tempest of the Sun-Bramble")
          { speaker: "girl", text: "Whoa—sand is blowing right through my forest canopy! The rift is howling!" },
          { speaker: "boy", text: "It's a Storm Seal! I'll plant my Anchor against the gale—ride the string and shatter the switches!" },
        ]),
        9: Object.freeze([
          { speaker: "boy", text: "Wait… did a cherry blossom just drift past a cactus? Our realms are finally leaning close." },
          { speaker: "girl", text: "I felt warm desert breeze on my cheeks! Hold on, Ren—the Oasis Temple can't be far!" },
        ]),
        12: Object.freeze([
          { speaker: "girl", text: "REN!! You're actually standing right there—not a shadow, not a tug, really YOU!" },
          { speaker: "boy", text: "Told you the knot wouldn't break. Come on—let's slice the temple crystals side by side!" },
        ]),
      }),
      summitEpilogue: Object.freeze([
        { speaker: "girl", text: "Look! The Oasis Loom just relit—emerald leaves blooming right out of golden stone." },
        { speaker: "boy", text: "One seam mended, three skies left. Ready to see where the Red String leads next?" },
      ]),
      memoryLanterns: Object.freeze([
        {
          id: "ch1_L1",
          chapterId: "ch1",
          sector: 2,
          realm: "girl",
          placementHint: "Sector 2 · Side Path A Scenic Overlook (Forest)",
          prefabHook: "det_forest_lantern",
          title: "Ribbon of the First Loom",
          lore: "Before the Great Parting, every season traded rain for sunlight along woven sky-bridges.",
          reaction: { speaker: "girl", text: "This lantern hums the same note as our Red String… someone tied us together on purpose." },
        },
        {
          id: "ch1_L2",
          chapterId: "ch1",
          sector: 5,
          realm: "boy",
          placementHint: "Sector 5 · Blind-Corner Canyon Terraces (Desert)",
          prefabHook: "det_desert_brazier",
          title: "Sun-Walker's Vow",
          lore: "Desert Masons carved anchor runes into sandstone so no sandstorm could sever traveling companions.",
          reaction: { speaker: "boy", text: "Ancient Anchor Runes… guess I'm not the first stubborn guardian to dig his heels in here." },
        },
        {
          id: "ch1_L3",
          chapterId: "ch1",
          sector: 8,
          realm: "girl",
          placementHint: "Sector 8 · Teammate-Gated Shortcut Vault (Forest)",
          prefabHook: "det_forest_lantern",
          title: "Fox & Fennec Legend",
          lore: "Folk tales say Forest Foxes and Desert Fennecs once shared one giant shade tree at the Oasis Summit.",
          reaction: { speaker: "girl", text: "Aww, our little foxes used to be neighbors! No wonder they keep cheering us toward the summit." },
        },
        {
          id: "ch1_L4",
          chapterId: "ch1",
          sector: 11,
          realm: "boy",
          placementHint: "Sector 11 · Pre-Portal Convergence Terrace (Desert)",
          prefabHook: "det_desert_brazier",
          title: "The Unfrayed Knot",
          lore: "Though distance stretches the crimson thread taut, two hearts moving in rhythm can pull horizons shut.",
          reaction: { speaker: "boy", text: "The gold portal is opening ahead. See you on the other side, Hana." },
        },
      ]),
    }),

    ch2: Object.freeze({
      id: "ch2",
      chapterIndex: 1,
      gameTitle: "2. Arctic ⇄ Ocean → Reef",
      storyTitle: "Frost & Tide",
      girlBiome: "arctic",
      boyBiome: "ocean",
      endBiome: "ocean",
      convergeLabel: "Coral Reef Temple",
      prologue: Object.freeze({
        heading: "Chapter II · Frost & Tide",
        subtitle: "Frozen spires split from sunlit coral seas. Hana skates across sheer glacier ice while Ren rides ocean updrafts.",
        lines: Object.freeze([
          { speaker: "girl", text: "Brrr! My boots are basically ice skates up here—don't let me slide off a glacier, Ren!" },
          { speaker: "boy", text: "I'm floating in warm coral tides! Anchor up anytime you need a Tether Snap to catch your edge." },
        ]),
      }),
      sectorBeats: Object.freeze({
        1: Object.freeze([
          { speaker: "boy", text: "Whoa, the sea breeze just lifted me two stories up! Ocean updrafts feel weightless!" },
          { speaker: "girl", text: "Save some warmth for me! Even the Scarf Penguins are judging my slippery landings." },
        ]),
        4: Object.freeze([
          { speaker: "girl", text: "Sync Vault below the frost! Give me a slow countdown before I skate past the pad!" },
          { speaker: "boy", text: "Bracing on the coral shelf—three, two, one, STOMP!" },
        ]),
        6: Object.freeze([
          { speaker: "boy", text: "The tide just froze mid-wave! A Cryo-Tidal Storm Seal is clamping the string!" },
          { speaker: "girl", text: "Lock your Anchor on the reef spire, Ren—I'll slingshot straight through the frost conduits!" },
        ]),
        9: Object.freeze([
          { speaker: "girl", text: "Look down—the glacier ice is melting into crystal-clear turquoise pools!" },
          { speaker: "boy", text: "And glowing snow-lanterns are bobbing on my waves. Our worlds are almost touching!" },
        ]),
        12: Object.freeze([
          { speaker: "boy", text: "Welcome to the Coral Reef Temple, ice-skater! Need a towel or a High-Five first?" },
          { speaker: "girl", text: "Definitely a High-Five! And race you up the twin wind fans to the Summit!" },
        ]),
      }),
      summitEpilogue: Object.freeze([
        { speaker: "boy", text: "Frost and tide back in balance—the reef is singing again." },
        { speaker: "girl", text: "Half the Sky-Loom restored! Though the thread is already tugging toward colder winds…" },
      ]),
      memoryLanterns: Object.freeze([
        {
          id: "ch2_L1",
          chapterId: "ch2",
          sector: 2,
          realm: "girl",
          placementHint: "Sector 2 · Side Path A Ice Ledge (Arctic)",
          prefabHook: "det_snow_lantern",
          title: "Glacier Bell-Ringer",
          lore: "Winter Keepers hung chime bells along frozen gorges so lost travelers could follow each other by ear.",
          reaction: { speaker: "girl", text: "Like our Red String—you don't need eyes on your partner when you know their rhythm." },
        },
        {
          id: "ch2_L2",
          chapterId: "ch2",
          sector: 5,
          realm: "boy",
          placementHint: "Sector 5 · S-Curve Coral Overlook (Ocean)",
          prefabHook: "det_coral_lamp",
          title: "Pearl Otter's Gift",
          lore: "Legend says Pearl Otters polish fallen sky-stars until they float, gifting buoyant leaps to gentle friends.",
          reaction: { speaker: "boy", text: "Explains why this little otter just handed me a glowing pearl and did a backflip." },
        },
        {
          id: "ch2_L3",
          chapterId: "ch2",
          sector: 8,
          realm: "girl",
          placementHint: "Sector 8 · Teammate-Gated Shortcut Vault (Arctic)",
          prefabHook: "det_snow_lantern",
          title: "Tide Beneath the Ice",
          lore: "Glacier and Reef are two halves of one heartbeat: ice cools the summer current, and tides soften the freeze.",
          reaction: { speaker: "girl", text: "No wonder everything felt unbalanced when we were apart. We really are a matched set." },
        },
        {
          id: "ch2_L4",
          chapterId: "ch2",
          sector: 11,
          realm: "boy",
          placementHint: "Sector 11 · Pre-Portal Coral Arch (Ocean)",
          prefabHook: "det_coral_lamp",
          title: "Song of the Convergence",
          lore: "When two distant anchors resonate in unison, the horizon parts like sea-foam around a lantern.",
          reaction: { speaker: "boy", text: "Golden archway dead ahead—step through on three, Hana!" },
        },
      ]),
    }),

    ch3: Object.freeze({
      id: "ch3",
      chapterIndex: 2,
      gameTitle: "3. Desert ⇄ Arctic → Frost",
      storyTitle: "The Longest Stretch",
      girlBiome: "desert",
      boyBiome: "arctic",
      endBiome: "arctic",
      convergeLabel: "Aurora Frost Temple",
      prologue: Object.freeze({
        heading: "Chapter III · The Longest Stretch",
        subtitle: "The realms flip under their feet: Hana faces howling Desert gales while Ren braces on sheer Arctic ice.",
        lines: Object.freeze([
          { speaker: "girl", text: "Wait—now I'M in the Desert?! Okay, respect, Ren—these solar gusts really shove!" },
          { speaker: "boy", text: "And I'm sliding on your glaciers! Good thing my Anchor bites straight into solid ice." },
        ]),
      }),
      sectorBeats: Object.freeze({
        1: Object.freeze([
          { speaker: "girl", text: "Funny how walking in your boots makes me appreciate every Anchor you planted back in Chapter 1." },
          { speaker: "boy", text: "Heh, likewise—these arctic jumps demand Spark-Mover nerve. Don't let the thread go slack!" },
        ]),
        4: Object.freeze([
          { speaker: "boy", text: "Deep Vault Spire again. The Red String feels stretched razor-thin down here…" },
          { speaker: "girl", text: "Thin, never broken. Lock your ice pad and let's ring both vaults together!" },
        ]),
        6: Object.freeze([
          { speaker: "girl", text: "Desert heat and Arctic squalls are colliding—the whole canyon is shaking!" },
          { speaker: "boy", text: "It's the toughest Storm Seal yet! Plant with me, breathe steady, and break it in three beats!" },
        ]),
        9: Object.freeze([
          { speaker: "boy", text: "Look up at the zenith—ribbons of aurora light are pouring out of the Red String itself!" },
          { speaker: "girl", text: "I see green and rose ribbons above the pyramids! We're pulling the whole sky together!" },
        ]),
        12: Object.freeze([
          { speaker: "girl", text: "Aurora Frost Temple! We traded worlds and STILL met right on time!" },
          { speaker: "boy", text: "Nothing left to doubt now. Side by side up the glacier stairs—let's light the aurora!" },
        ]),
      }),
      summitEpilogue: Object.freeze([
        { speaker: "girl", text: "Three temples gleaming… the Sky-Loom's final peak is glowing above the clouds." },
        { speaker: "boy", text: "One last journey across the unseen realms, Hana. Let's bring the whole sky home." },
      ]),
      memoryLanterns: Object.freeze([
        {
          id: "ch3_L1",
          chapterId: "ch3",
          sector: 2,
          realm: "girl",
          placementHint: "Sector 2 · Side Path A Sandstone Spire (Desert)",
          prefabHook: "det_desert_brazier",
          title: "Mirror of Two Climates",
          lore: "When fire and frost refuse to listen, storms tear the sky; when they share one thread, auroras bloom.",
          reaction: { speaker: "girl", text: "Aurora light made from desert sun and arctic frost… I have to see that with Ren." },
        },
        {
          id: "ch3_L2",
          chapterId: "ch3",
          sector: 5,
          realm: "boy",
          placementHint: "Sector 5 · Blind-Corner Ice Overlook (Arctic)",
          prefabHook: "det_snow_lantern",
          title: "The Anchor's Promise",
          lore: "True strength is not refusing to move—it is holding firm at the exact second your partner leaps.",
          reaction: { speaker: "boy", text: "Hold firm so she can fly. Yeah… I can live with that motto." },
        },
        {
          id: "ch3_L3",
          chapterId: "ch3",
          sector: 8,
          realm: "girl",
          placementHint: "Sector 8 · Teammate-Gated Shortcut Vault (Desert)",
          prefabHook: "det_desert_brazier",
          title: "Footprints in Sand & Snow",
          lore: "Wind erases tracks in dunes and blizzards bury paths in ice, yet the Red String remembers every step.",
          reaction: { speaker: "girl", text: "Even when we couldn't see each other, we never actually walked alone." },
        },
        {
          id: "ch3_L4",
          chapterId: "ch3",
          sector: 11,
          realm: "boy",
          placementHint: "Sector 11 · Pre-Portal Aurora Ledge (Arctic)",
          prefabHook: "det_snow_lantern",
          title: "Threshold of the Northern Crown",
          lore: "Beyond the eleventh bend, the veil thins until a partner's laughter carries clear across the chasm.",
          reaction: { speaker: "boy", text: "Wait—I just heard Hana laugh through the portal! Coming through!" },
        },
      ]),
    }),

    ch4: Object.freeze({
      id: "ch4",
      chapterIndex: 3,
      gameTitle: "4. Forest ⇄ Ocean → Sky",
      storyTitle: "Weaving the Sky-Loom",
      girlBiome: "forest",
      boyBiome: "ocean",
      endBiome: "desert", // golden sunlit sky sanctuary in game.js CHAPTER_CONFIGS[3]
      convergeLabel: "Sunlit Sky Temple",
      prologue: Object.freeze({
        heading: "Chapter IV · Weaving the Sky-Loom",
        subtitle: "Blossom canopy meets radiant tide one final time—rising toward the golden Sunlit Sky Temple to mend the world.",
        lines: Object.freeze([
          { speaker: "girl", text: "One last split, Ren! Forest petals up here, ocean spray down there—let's make this run shine!" },
          { speaker: "boy", text: "The Red String is blazing pure gold already. Every mechanic we've mastered leads straight to the Summit!" },
        ]),
      }),
      sectorBeats: Object.freeze({
        1: Object.freeze([
          { speaker: "boy", text: "All the critters are lining the cliffs cheering us on—even the otters are waving!" },
          { speaker: "girl", text: "Because they know we're tying the final Knot of Return! Stay with me, Anchor!" },
        ]),
        4: Object.freeze([
          { speaker: "girl", text: "Final Dual-Realm Sync Vault! No countdown needed this time—I can feel your timing!" },
          { speaker: "boy", text: "Read my mind, Spark. Let's lock it in one clean beat!" },
        ]),
        6: Object.freeze([
          { speaker: "boy", text: "The Sky-Loom's last Storm Seal! Golden lightning is rippling down both realms!" },
          { speaker: "girl", text: "Everything we've learned—Shield, Slingshot, Harmony! Let's shatter this seal wide open!" },
        ]),
        9: Object.freeze([
          { speaker: "girl", text: "I can see the Sunlit Sky Temple floating right above the clouds! We're almost home!" },
          { speaker: "boy", text: "Hold onto that momentum—three more bends and we never have to cross separate realms again." },
        ]),
        12: Object.freeze([
          { speaker: "girl", text: "WE MADE IT! Look at this golden sky—forest, desert, glacier, and sea all shining together!" },
          { speaker: "boy", text: "One last climb to the Dual Summit Pads, Hana. Let's tie the Red String into the Sky-Loom!" },
        ]),
      }),
      summitEpilogue: Object.freeze([
        { speaker: "girl", text: "The Sky-Loom is whole! Every floating island is connected again—and our Red String still glows!" },
        { speaker: "boy", text: "Wouldn't trade it for anything. Ready to explore the whole mended sky together, partner?" },
      ]),
      memoryLanterns: Object.freeze([
        {
          id: "ch4_L1",
          chapterId: "ch4",
          sector: 2,
          realm: "girl",
          placementHint: "Sector 2 · Side Path A Canopy Arch (Forest)",
          prefabHook: "det_forest_lantern",
          title: "Seed of the Sky-Loom",
          lore: "The first weavers were two small travelers who refused to let go when the clouds drifted apart.",
          reaction: { speaker: "girl", text: "Wait… two travelers who refused to let go? Sounds a whole lot like us, Ren!" },
        },
        {
          id: "ch4_L2",
          chapterId: "ch4",
          sector: 5,
          realm: "boy",
          placementHint: "Sector 5 · Blind-Corner Reef Balcony (Ocean)",
          prefabHook: "det_coral_lamp",
          title: "Tide-Keeper's Blessing",
          lore: "Every befriended fox, fennec, penguin, and otter carries a bright ember of the unbroken sky.",
          reaction: { speaker: "boy", text: "No wonder petting every critter along the way kept our hearts full." },
        },
        {
          id: "ch4_L3",
          chapterId: "ch4",
          sector: 8,
          realm: "girl",
          placementHint: "Sector 8 · Teammate-Gated Shortcut Vault (Forest)",
          prefabHook: "det_forest_lantern",
          title: "Harmony of Opposites",
          lore: "Spark without Anchor drifts into the clouds; Anchor without Spark stays rooted below. Together they fly.",
          reaction: { speaker: "girl", text: "Spark and Anchor… yeah, I'm never letting go of this thread." },
        },
        {
          id: "ch4_L4",
          chapterId: "ch4",
          sector: 11,
          realm: "boy",
          placementHint: "Sector 11 · Pre-Portal Sunlit Reef Terrace (Ocean)",
          prefabHook: "det_coral_lamp",
          title: "The Knot of Return",
          lore: "When both footprints meet upon the Sunlit Summit, the Great Parting ends and the Sky-Loom sings anew.",
          reaction: { speaker: "boy", text: "Final portal lit. Let's finish what we started, Hana!" },
        },
      ]),
    }),
  });

  // Flat lookup map for all 16 Memory Lanterns
  const MEMORY_LANTERNS_BY_ID = Object.freeze(
    Object.values(CHAPTERS).reduce((acc, ch) => {
      for (const lantern of ch.memoryLanterns) {
        acc[lantern.id] = lantern;
      }
      return acc;
    }, {})
  );

  // =========================================================================
  // 3. REACTIVE CO-OP BANTER POOLS (Charming, Brief, Non-Blocking)
  // =========================================================================
  const EVENT_COOLDOWNS = Object.freeze({
    rescue: 12.0,
    high_five: 14.0,
    storm_survived: 18.0,
    reunion: 30.0,
    super_slingshot: 16.0,
    tether_snap: 15.0,
    playful_tug: 15.0,
    animal_blessing: 14.0,
    tether_taut: 20.0,
    partner_peek: 18.0,
    cozy_respawn: 16.0,
    harmonic_surge: 20.0,
    convergence_trial_clear: 30.0,
  });

  const EVENT_PRIORITIES = Object.freeze({
    rescue: PRIORITY.REACTIVE_HIGH,
    high_five: PRIORITY.REACTIVE_HIGH,
    storm_survived: PRIORITY.REACTIVE_HIGH,
    reunion: PRIORITY.CRITICAL,
    super_slingshot: PRIORITY.AMBIENT,
    tether_snap: PRIORITY.AMBIENT,
    playful_tug: PRIORITY.AMBIENT,
    animal_blessing: PRIORITY.AMBIENT,
    tether_taut: PRIORITY.AMBIENT,
    partner_peek: PRIORITY.AMBIENT,
    cozy_respawn: PRIORITY.AMBIENT,
    harmonic_surge: PRIORITY.REACTIVE_HIGH,
    convergence_trial_clear: PRIORITY.STORY,
  });

  const BANTER_POOLS = Object.freeze({
    rescue: Object.freeze([
      { id: "rsc_1", speaker: "girl", whenSaved: "girl", text: "WHOA—nice catch, Ren! My heart totally stayed on that cliff!" },
      { id: "rsc_2", speaker: "boy", whenSaved: "girl", text: "Gotcha! That's why I keep my boots planted, Spark." },
      { id: "rsc_3", speaker: "girl", whenSaved: "girl", text: "Best fishing reel in four biomes! Thanks for the lift!" },
      { id: "rsc_4", speaker: "boy", whenSaved: "boy", text: "Okay, okay—official thank-you for hauling your heavy Anchor back up!" },
      { id: "rsc_5", speaker: "girl", whenSaved: "boy", text: "Ha! Who's rescuing who now, Stone-Knot? Stay on the ledge!" },
      { id: "rsc_6", speaker: "boy", whenSaved: "boy", text: "Gravity tried to steal me and the Red String said nope!" },
    ]),
    high_five: Object.freeze([
      { id: "hf_1", speaker: "girl", text: "BOOM! Worth crossing eleven unseen canyons just for that High-Five!" },
      { id: "hf_2", speaker: "boy", text: "Crisp form, Spark! Even the stars jumped out to cheer." },
      { id: "hf_3", speaker: "girl", text: "Ten out of ten slap! Unstoppable duo energy!" },
      { id: "hf_4", speaker: "boy", text: "Finally doing that in person beats waving across a chasm." },
      { id: "hf_5", speaker: "girl", text: "Double-star High-Five! Tell me that didn't feel iconic!" },
    ]),
    storm_survived: Object.freeze([
      { id: "stm_1", speaker: "boy", text: "Gale's over! Anchor held like bedrock—you still in one piece, Hana?" },
      { id: "stm_2", speaker: "girl", text: "Didn't even budge! Felt your Anchor shield all the way down the thread!" },
      { id: "stm_3", speaker: "boy", text: "Nice try, sky storm—you'll have to blow harder than that to move us." },
      { id: "stm_4", speaker: "girl", text: "Phew! Wind in my hair, zero scrapes. Let's move before the next gust!" },
      { id: "stm_5", speaker: "boy", text: "Storm weathered cleanly. That's what teamwork feels like!" },
    ]),
    reunion: Object.freeze([
      { id: "reu_1", speaker: "girl", text: "Same sky, same ground—finally! Don't blink or I'll race ahead!" },
      { id: "reu_2", speaker: "boy", text: "No more unseen realms. Let's clear this Temple side by side!" },
      { id: "reu_3", speaker: "girl", text: "The Red String feels twice as bright now that I can actually see you!" },
      { id: "reu_4", speaker: "boy", text: "Good to see your grin again, Hana. Summit's right ahead!" },
    ]),
    super_slingshot: Object.freeze([
      { id: "ss_1", speaker: "girl", text: "SUPER SLINGSHOT! Thanks for the launchpad, Ren—sending a speed spark back!" },
      { id: "ss_2", speaker: "boy", text: "Felt that Spark Surge hit my boots! Fly safe up there!" },
      { id: "ss_3", speaker: "girl", text: "Wheeee! Anchor-boosted dashes should honestly be illegal!" },
      { id: "ss_4", speaker: "boy", text: "Line's taut, launch clean—keep riding that golden trail!" },
      { id: "ss_5", speaker: "girl", text: "Like launching off a rainbow bowstring! Again!" },
    ]),
    tether_snap: Object.freeze([
      { id: "ts_1", speaker: "girl", text: "Snap-braked right before the edge! Glacier ice has nothing on us!" },
      { id: "ts_2", speaker: "boy", text: "Clean Tether Snap! Saved your momentum and your balance." },
      { id: "ts_3", speaker: "girl", text: "Zipped straight out of that drift—smooth like silk!" },
      { id: "ts_4", speaker: "boy", text: "Anytime you start skating sideways, just pull the line!" },
    ]),
    playful_tug: Object.freeze([
      { id: "tug_1", speaker: "girl", whenInitiator: "boy", text: "Hey! Stop tugging my pinky—I almost dropped my star!" },
      { id: "tug_2", speaker: "boy", whenInitiator: "girl", text: "Whoa—hop! Was that a signal or are you just poking me?" },
      { id: "tug_3", speaker: "girl", whenInitiator: "girl", text: "Boop! Just checking you're still awake over there, Ren!" },
      { id: "tug_4", speaker: "boy", whenInitiator: "boy", text: "Tug-tug! Keeping the Red String lively between puzzles." },
      { id: "tug_5", speaker: "girl", text: "Haha, okay—message received loud and bouncy!" },
    ]),
    animal_blessing: Object.freeze([
      { id: "ani_f1", speaker: "girl", biome: "forest", text: "A Forest Fox! It literally gave us zoomies—best hiking buddy ever!" },
      { id: "ani_f2", speaker: "boy", biome: "forest", text: "Fluffy tail, +10 seconds, and fast boots? Forest Foxes rule." },
      { id: "ani_d1", speaker: "boy", biome: "desert", text: "Desert Fennec dug up a hidden star AND blocked the wind—tiny hero!" },
      { id: "ani_d2", speaker: "girl", biome: "desert", text: "Look at those giant fennec ears! Instant wind-shield upgrade!" },
      { id: "ani_a1", speaker: "girl", biome: "arctic", text: "Scarf Penguin shared its glacier grip! Finally, no more banana-peel ice!" },
      { id: "ani_a2", speaker: "boy", biome: "arctic", text: "Respect the scarf—this little penguin walks steadier than I do." },
      { id: "ani_o1", speaker: "boy", biome: "ocean", text: "Pearl Otter clapped its paws and boosted our jump! Pure sea magic." },
      { id: "ani_o2", speaker: "girl", biome: "ocean", text: "Aww, it showed off its shiny pearl! Feeling super bouncy now!" },
    ]),
    tether_taut: Object.freeze([
      { id: "taut_1", speaker: "boy", text: "Whoa, easy speedster—the Red String is stretched tight! Wait up!" },
      { id: "taut_2", speaker: "girl", text: "Thread's humming taut! Let's catch up in the other realm!" },
      { id: "taut_3", speaker: "boy", text: "Hitting elastic limit—swap over and pull me forward!" },
      { id: "taut_4", speaker: "girl", text: "Not leaving you behind, Ren—feeling that golden tug!" },
    ]),
    partner_peek: Object.freeze([
      { id: "pk_1", speaker: "girl", text: "Peeking through the string… oh, your canyon looks awesome from here!" },
      { id: "pk_2", speaker: "boy", text: "Checking in on your realm—looking sharp over there, Hana!" },
      { id: "pk_3", speaker: "girl", text: "Little window across worlds! I can see your puzzle switches!" },
      { id: "pk_4", speaker: "boy", text: "Good view through the Red String—let's sync our next move." },
    ]),
    cozy_respawn: Object.freeze([
      { id: "cz_1", speaker: "girl", text: "Haha, pretend nobody saw that tumble! Back on the ledge!" },
      { id: "cz_2", speaker: "boy", text: "Smooth recovery—zero hearts hurt, pride only slightly dented." },
      { id: "cz_3", speaker: "girl", text: "Cozy bounce-back! That jump totally works on try number two!" },
      { id: "cz_4", speaker: "boy", text: "Dusting off the cape—let's nail it this time!" },
    ]),
    harmonic_surge: Object.freeze([
      { id: "hs_1", speaker: "girl", text: "HARMONIC SURGE! The Red String is blazing gold—I feel unstoppable!" },
      { id: "hs_2", speaker: "boy", text: "3.0x Resonance locked! Everything we touch is singing in sync!" },
      { id: "hs_3", speaker: "girl", text: "Golden wind under our heels—let's fly through this sector!" },
      { id: "hs_4", speaker: "boy", text: "Pure co-op harmony! Ride the Surge while the aura shines!" },
    ]),
    convergence_trial_clear: Object.freeze([
      { id: "ct_1", speaker: "girl", text: "THE STORM SEAL SHATTERED! Did you feel the sky open up, Ren?!" },
      { id: "ct_2", speaker: "boy", text: "Three clean beats and the storm folded! Onward to Sector 7!" },
      { id: "ct_3", speaker: "girl", text: "Halfway through and stronger than ever—nothing can stop this thread!" },
      { id: "ct_4", speaker: "boy", text: "Storm broken, bridge raised! Take a bow, Spark!" },
    ]),
  });

  // =========================================================================
  // 4. STORY BEAT & BANTER CONTROLLER (Cooldown + Priority + Shuffle-Bag Dedup)
  // =========================================================================
  class StoryBeatManager {
    constructor(options = {}) {
      this.globalBanterCooldown = options.globalBanterCooldown ?? 6.5;
      this.defaultLineDuration = options.defaultLineDuration ?? 3.6;
      this.storyLineDuration = options.storyLineDuration ?? 4.2;
      this.maxQueueSize = options.maxQueueSize ?? 4;
      this.mode = options.mode || "solo"; // "solo" | "2p" | "online"
      this.localChar = options.localChar || "girl"; // for PiP suggestion in Solo/Online
      this.onEmit = typeof options.onEmit === "function" ? options.onEmit : null;
      this.rng = typeof options.rng === "function" ? options.rng : Math.random;

      this.simTime = 0;
      this.currentChapterId = "ch1";
      this.lastBanterTime = -999;
      this.eventLastFired = {};
      this.triggeredBeats = new Set();
      this.collectedLanterns = new Set();
      this.shuffleBags = {};
      this.lastLineIdByEvent = {};
      this.activeLine = null;
      this.queue = [];
      this.history = [];
    }

    setMode(mode, localChar) {
      if (mode) this.mode = mode;
      if (localChar) this.localChar = localChar;
    }

    getChapter(chapterId = this.currentChapterId) {
      return CHAPTERS[chapterId] || CHAPTERS.ch1;
    }

    startChapter(chapterId, opts = {}) {
      const ch = CHAPTERS[chapterId] || CHAPTERS.ch1;
      this.currentChapterId = ch.id;
      this.triggeredBeats.clear();
      this.queue = [];
      this.activeLine = null;
      // Preserve collectedLanterns across chapters/runs (campaign codex!) and reset per-run clocks
      this.lastBanterTime = this.simTime - this.globalBanterCooldown;
      this.eventLastFired = {};

      if (opts.autoPrologue !== false) {
        return this.triggerPrologue();
      }
      return { emitted: false, reason: "prologue_deferred" };
    }

    triggerPrologue() {
      const key = `${this.currentChapterId}:prologue`;
      if (this.triggeredBeats.has(key)) {
        return { emitted: false, reason: "already_triggered" };
      }
      this.triggeredBeats.add(key);
      const ch = this.getChapter();
      return this._enqueueSequence(ch.prologue.lines, {
        channel: "prologue",
        priority: PRIORITY.CRITICAL,
        subtext: ch.prologue.heading,
        duration: this.storyLineDuration,
        eventKey: key,
      });
    }

    onSectorEnter(sectorNum) {
      const sec = Number(sectorNum);
      if (!KEY_STORY_SECTORS.includes(sec)) {
        return { emitted: false, reason: "non_story_sector" };
      }
      if (sec === 12) {
        return this.onReunion();
      }
      const key = `${this.currentChapterId}:sector_${sec}`;
      if (this.triggeredBeats.has(key)) {
        return { emitted: false, reason: "already_triggered" };
      }
      const ch = this.getChapter();
      const lines = ch.sectorBeats[sec];
      if (!lines || !lines.length) {
        return { emitted: false, reason: "no_beat_defined" };
      }
      this.triggeredBeats.add(key);
      return this._enqueueSequence(lines, {
        channel: "sector_beat",
        priority: PRIORITY.STORY,
        subtext: `Sector ${sec}/12 · ${ch.storyTitle}`,
        duration: this.storyLineDuration,
        eventKey: key,
      });
    }

    onReunion() {
      const key = `${this.currentChapterId}:sector_12_reunion`;
      if (this.triggeredBeats.has(key)) {
        return { emitted: false, reason: "already_triggered" };
      }
      this.triggeredBeats.add(key);
      const ch = this.getChapter();
      return this._enqueueSequence(ch.sectorBeats[12], {
        channel: "reunion_climax",
        priority: PRIORITY.CRITICAL,
        subtext: `✨ Worlds Reunited · ${ch.convergeLabel}`,
        duration: this.storyLineDuration + 0.4,
        eventKey: key,
      });
    }

    onSummitClear() {
      const key = `${this.currentChapterId}:summit_epilogue`;
      if (this.triggeredBeats.has(key)) {
        return { emitted: false, reason: "already_triggered" };
      }
      this.triggeredBeats.add(key);
      const ch = this.getChapter();
      return this._enqueueSequence(ch.summitEpilogue, {
        channel: "summit_epilogue",
        priority: PRIORITY.CRITICAL,
        subtext: `★ Chapter Cleared · ${ch.storyTitle}`,
        duration: this.storyLineDuration + 0.4,
        eventKey: key,
      });
    }

    collectMemoryLantern(lanternId) {
      const lantern = MEMORY_LANTERNS_BY_ID[lanternId];
      if (!lantern) {
        return { ok: false, reason: "unknown_lantern", newlyCollected: false };
      }
      const newlyCollected = !this.collectedLanterns.has(lantern.id);
      if (newlyCollected) {
        this.collectedLanterns.add(lantern.id);
      }

      const progress = this.getLanternProgress(lantern.chapterId);
      const seq = [
        { speaker: "narrator", text: `“${lantern.lore}”` },
      ];
      if (lantern.reaction) {
        seq.push(lantern.reaction);
      }
      const emitResult = this._enqueueSequence(seq, {
        channel: "memory_lantern",
        priority: PRIORITY.STORY,
        subtext: `🏮 Memory Lantern (${progress.chapterFound}/${progress.chapterTotal}) · ${lantern.title}`,
        duration: this.storyLineDuration + 0.3,
        eventKey: `lantern:${lantern.id}`,
      });

      return {
        ok: true,
        newlyCollected,
        lantern,
        chapterProgress: `${progress.chapterFound}/${progress.chapterTotal}`,
        totalProgress: `${progress.totalFound}/${progress.totalCount}`,
        emitted: emitResult.emitted,
      };
    }

    triggerBanter(eventType, context = {}) {
      const pool = BANTER_POOLS[eventType];
      if (!pool || !pool.length) {
        return { emitted: false, suppressed: true, reason: "unknown_event" };
      }

      const priority = EVENT_PRIORITIES[eventType] ?? PRIORITY.AMBIENT;
      const evCd = EVENT_COOLDOWNS[eventType] ?? 12.0;

      // 1. Never let lower-priority reactive banter interrupt an active higher-priority story/critical line
      if (this.activeLine && this.activeLine.priority > priority) {
        return { emitted: false, suppressed: true, reason: "higher_priority_active" };
      }

      // 2. Per-event cooldown check
      const lastEv = this.eventLastFired[eventType];
      if (lastEv !== undefined && (this.simTime - lastEv) < evCd) {
        return {
          emitted: false,
          suppressed: true,
          reason: "event_cooldown",
          retryAfter: +(evCd - (this.simTime - lastEv)).toFixed(2),
        };
      }

      // 3. Global anti-spam banter cooldown (bypassed only by STORY / CRITICAL)
      if (priority < PRIORITY.STORY && (this.simTime - this.lastBanterTime) < this.globalBanterCooldown) {
        return {
          emitted: false,
          suppressed: true,
          reason: "global_cooldown",
          retryAfter: +(this.globalBanterCooldown - (this.simTime - this.lastBanterTime)).toFixed(2),
        };
      }

      if (this.activeLine && this.activeLine.priority === priority && priority <= PRIORITY.AMBIENT) {
        return { emitted: false, suppressed: true, reason: "active_line_busy" };
      }

      // 4. Contextual filtering + Shuffle-Bag Deduplication
      const candidatePool = this._filterPool(pool, context);
      const chosen = this._drawFromShuffleBag(eventType, candidatePool);
      if (!chosen) {
        return { emitted: false, suppressed: true, reason: "empty_pool" };
      }

      this.eventLastFired[eventType] = this.simTime;
      if (priority < PRIORITY.STORY) {
        this.lastBanterTime = this.simTime;
      }

      const subtext = context.subtext || "";
      return this._enqueueSequence([chosen], {
        channel: "banter",
        priority,
        subtext,
        duration: this.defaultLineDuration,
        eventKey: `${eventType}:${chosen.id}`,
      });
    }

    _filterPool(pool, ctx) {
      let filtered = pool;
      if (ctx.biome) {
        const byBiome = filtered.filter((l) => !l.biome || l.biome === ctx.biome);
        if (byBiome.length) filtered = byBiome;
      }
      if (ctx.savedChar) {
        const bySaved = filtered.filter((l) => !l.whenSaved || l.whenSaved === ctx.savedChar);
        if (bySaved.length) filtered = bySaved;
      }
      if (ctx.initiator) {
        const byInit = filtered.filter((l) => !l.whenInitiator || l.whenInitiator === ctx.initiator);
        if (byInit.length) filtered = byInit;
      }
      return filtered;
    }

    _drawFromShuffleBag(eventType, candidatePool) {
      const candidateIds = new Set(candidatePool.map((l) => l.id));
      const bagKey = `${eventType}:${[...candidateIds].sort().join(",")}`;
      let bag = this.shuffleBags[bagKey];

      if (!bag || bag.length === 0) {
        bag = candidatePool.map((l) => l.id);
        // Fisher-Yates shuffle
        for (let i = bag.length - 1; i > 0; i--) {
          const j = Math.floor(this.rng() * (i + 1));
          const tmp = bag[i];
          bag[i] = bag[j];
          bag[j] = tmp;
        }
        // Prevent immediate back-to-back repeat across bag refill boundary
        const lastId = this.lastLineIdByEvent[bagKey];
        if (bag.length > 1 && bag[bag.length - 1] === lastId) {
          const swapIdx = 0;
          const tmp = bag[bag.length - 1];
          bag[bag.length - 1] = bag[swapIdx];
          bag[swapIdx] = tmp;
        }
        this.shuffleBags[bagKey] = bag;
      }

      const nextId = bag.pop();
      this.lastLineIdByEvent[bagKey] = nextId;
      return candidatePool.find((l) => l.id === nextId) || candidatePool[0];
    }

    _buildEntry(rawLine, meta) {
      const ch = CHARACTERS[rawLine.speaker] || CHARACTERS.narrator;
      const pipSuggested =
        this.mode !== "2p" &&
        rawLine.speaker !== "narrator" &&
        rawLine.speaker !== this.localChar;
      return {
        speakerId: ch.key,
        speaker: ch.name,
        roleTitle: ch.title,
        roleIcon: ch.roleIcon,
        accentHex: ch.accentHex,
        text: rawLine.text,
        subtext: meta.subtext || "",
        channel: meta.channel,
        priority: meta.priority,
        duration: meta.duration,
        remaining: meta.duration,
        eventKey: meta.eventKey,
        emittedAt: this.simTime,
        pipSuggested,
      };
    }

    _enqueueSequence(lines, meta) {
      const entries = lines.map((l) => this._buildEntry(l, meta));
      if (!entries.length) return { emitted: false, reason: "no_lines" };

      // Preempt lower-priority active line & clear lower-priority backlog cleanly
      if (this.activeLine && meta.priority > this.activeLine.priority) {
        this.activeLine = null;
        this.queue = this.queue.filter((q) => q.priority >= meta.priority);
      }

      for (const entry of entries) {
        if (!this.activeLine) {
          this.activeLine = entry;
          this.history.push(entry);
          if (this.onEmit) this.onEmit(entry);
        } else if (this.queue.length < this.maxQueueSize) {
          this.queue.push(entry);
        }
      }

      return {
        emitted: true,
        suppressed: false,
        active: this.getActiveSubtitle(),
        queuedCount: this.queue.length,
      };
    }

    update(dt) {
      let step = Math.max(0, Number(dt) || 0);
      if (step === 0) {
        if (!this.activeLine) this._advanceQueue();
        return this.getActiveSubtitle();
      }
      let remainingStep = step;
      while (remainingStep > 0) {
        if (!this.activeLine) {
          this._advanceQueue();
          if (!this.activeLine) {
            this.simTime += remainingStep;
            remainingStep = 0;
            break;
          }
        }
        if (remainingStep >= this.activeLine.remaining) {
          const consumed = this.activeLine.remaining;
          this.simTime += consumed;
          remainingStep -= consumed;
          this.activeLine = null;
          this._advanceQueue();
        } else {
          this.simTime += remainingStep;
          this.activeLine.remaining -= remainingStep;
          remainingStep = 0;
        }
      }
      return this.getActiveSubtitle();
    }

    _advanceQueue() {
      if (!this.activeLine && this.queue.length > 0) {
        this.activeLine = this.queue.shift();
        this.activeLine.emittedAt = this.simTime;
        this.history.push(this.activeLine);
        if (this.onEmit) this.onEmit(this.activeLine);
      }
    }

    getActiveSubtitle() {
      if (!this.activeLine) return null;
      const a = this.activeLine;
      const elapsed = Math.max(0, a.duration - a.remaining);
      return {
        speakerId: a.speakerId,
        speaker: a.speaker,
        roleTitle: a.roleTitle,
        roleIcon: a.roleIcon,
        accentHex: a.accentHex,
        text: a.text,
        subtext: a.subtext,
        channel: a.channel,
        priority: a.priority,
        remaining: +Math.max(0, a.remaining).toFixed(2),
        progress: +Math.min(1, elapsed / Math.max(0.001, a.duration)).toFixed(3),
        pipSuggested: a.pipSuggested,
      };
    }

    getLanternProgress(chapterId = this.currentChapterId) {
      const ch = this.getChapter(chapterId);
      const chapterTotal = ch.memoryLanterns.length;
      const chapterFound = ch.memoryLanterns.filter((l) => this.collectedLanterns.has(l.id)).length;
      const totalCount = Object.keys(MEMORY_LANTERNS_BY_ID).length;
      return {
        chapterId: ch.id,
        chapterFound,
        chapterTotal,
        totalFound: this.collectedLanterns.size,
        totalCount,
      };
    }

    getCodexSummary() {
      return Object.values(CHAPTERS).map((ch) => ({
        chapterId: ch.id,
        storyTitle: ch.storyTitle,
        gameTitle: ch.gameTitle,
        lanterns: ch.memoryLanterns.map((l) => ({
          id: l.id,
          sector: l.sector,
          realm: l.realm,
          title: l.title,
          found: this.collectedLanterns.has(l.id),
          lore: this.collectedLanterns.has(l.id) ? l.lore : "Undiscovered Memory Lantern",
        })),
      }));
    }

    exportProgress() {
      return JSON.stringify({
        version: 1,
        collectedLanterns: [...this.collectedLanterns].sort(),
      });
    }

    importProgress(rawJson) {
      try {
        const parsed = typeof rawJson === "string" ? JSON.parse(rawJson) : rawJson;
        if (!parsed || !Array.isArray(parsed.collectedLanterns)) return false;
        this.collectedLanterns.clear();
        for (const id of parsed.collectedLanterns) {
          if (MEMORY_LANTERNS_BY_ID[id]) this.collectedLanterns.add(id);
        }
        return true;
      } catch (e) {
        return false;
      }
    }
  }

  // =========================================================================
  // 5. INLINE VERIFICATION SELF-TESTS (node story_beats_module.js)
  // =========================================================================
  function runSelfTests() {
    const assert = (cond, msg) => {
      if (!cond) throw new Error(`ASSERTION FAILED: ${msg}`);
    };

    // Deterministic LCG PRNG for reproducible tests
    let seed = 42;
    const detRng = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };

    // Test 1: Structural & Canon Alignment with game.js CHAPTER_CONFIGS
    const expectedBiomes = {
      ch1: ["forest", "desert", "forest"],
      ch2: ["arctic", "ocean", "ocean"],
      ch3: ["desert", "arctic", "arctic"],
      ch4: ["forest", "ocean", "desert"],
    };
    const chapterIds = Object.keys(CHAPTERS);
    assert(chapterIds.length === 4, "Must define exactly 4 chapters");
    let totalLanterns = 0;
    for (const cid of chapterIds) {
      const ch = CHAPTERS[cid];
      const [gB, bB, eB] = expectedBiomes[cid];
      assert(ch.girlBiome === gB && ch.boyBiome === bB && ch.endBiome === eB, `${cid} biomes must match game.js CHAPTER_CONFIGS`);
      assert(ch.prologue.lines.length === 2, `${cid} prologue must have 2 crisp duo lines`);
      for (const sec of KEY_STORY_SECTORS) {
        assert(Array.isArray(ch.sectorBeats[sec]) && ch.sectorBeats[sec].length === 2, `${cid} must define Sector ${sec} 2-line beat`);
        for (const l of ch.sectorBeats[sec]) {
          assert(l.text.length <= 130, `${cid} S${sec} line too long for non-blocking HUD (${l.text.length} chars)`);
        }
      }
      assert(ch.memoryLanterns.length === 4, `${cid} must have 4 collectible Memory Lanterns`);
      totalLanterns += ch.memoryLanterns.length;
    }
    assert(totalLanterns === 16, "Must have 16 total Memory Lanterns across 4 chapters");

    // Test 2: Prologue sequencing & non-blocking expiry
    const emittedLog = [];
    const mgr = new StoryBeatManager({ rng: detRng, onEmit: (e) => emittedLog.push(e) });
    const pRes = mgr.startChapter("ch1");
    assert(pRes.emitted === true, "startChapter should auto-emit prologue");
    assert(mgr.getActiveSubtitle().speaker === "Hana", "Line 1 of Ch1 prologue should be Hana");
    assert(mgr.queue.length === 1, "Line 2 of Ch1 prologue should be queued");
    mgr.update(2.0);
    assert(mgr.getActiveSubtitle().speaker === "Hana", "Hana should still be speaking at t=2.0s");
    mgr.update(2.5);
    assert(mgr.getActiveSubtitle().speaker === "Ren", "Ren reply should auto-advance after Line 1 finishes");
    mgr.update(4.5);
    assert(mgr.getActiveSubtitle() === null, "Subtitle should clear cleanly after prologue ends");

    // Test 3: Key sector story beats (1, 4, 6, 9, 12) + once-per-run guard
    for (const sec of [1, 4, 6, 9]) {
      const r1 = mgr.onSectorEnter(sec);
      assert(r1.emitted === true, `Sector ${sec} beat should emit`);
      const rDup = mgr.onSectorEnter(sec);
      assert(rDup.emitted === false && rDup.reason === "already_triggered", `Sector ${sec} must not re-fire in same run`);
      mgr.update(10.0);
    }
    const nonStory = mgr.onSectorEnter(3);
    assert(nonStory.emitted === false && nonStory.reason === "non_story_sector", "Non-key sector should not fire story beat");

    // Test 4: Collectible Memory Lanterns + Persistence Round-Trip
    const l1 = mgr.collectMemoryLantern("ch1_L1");
    assert(l1.ok && l1.newlyCollected && l1.chapterProgress === "1/4" && l1.totalProgress === "1/16", "First lantern should count 1/4");
    const l1Again = mgr.collectMemoryLantern("ch1_L1");
    assert(l1Again.ok && !l1Again.newlyCollected && l1Again.chapterProgress === "1/4", "Duplicate lantern collection must not double-count");
    mgr.collectMemoryLantern("ch1_L2");
    mgr.collectMemoryLantern("ch1_L3");
    mgr.collectMemoryLantern("ch1_L4");
    assert(mgr.getLanternProgress("ch1").chapterFound === 4, "Chapter 1 should show 4/4 lanterns collected");
    const saved = mgr.exportProgress();
    const mgr2 = new StoryBeatManager({ rng: detRng });
    assert(mgr2.importProgress(saved) === true, "importProgress should succeed");
    assert(mgr2.getLanternProgress("ch1").chapterFound === 4, "Restored manager should retain 4/4 lanterns");
    mgr.update(25.0);
    assert(mgr.getActiveSubtitle() === null, "All queued lantern lines should drain cleanly after 25s");

    // Test 5: Reactive Co-op Banter Cooldowns (Per-Event & Global Anti-Spam)
    const rsc1 = mgr.triggerBanter("rescue", { savedChar: "girl" });
    assert(rsc1.emitted === true, "First rescue banter should emit");
    const rscSpam = mgr.triggerBanter("rescue", { savedChar: "girl" });
    assert(rscSpam.suppressed === true && rscSpam.reason === "event_cooldown", "Immediate rescue repeat must be suppressed by event cooldown");
    const hfTooSoon = mgr.triggerBanter("high_five");
    assert(hfTooSoon.suppressed === true && hfTooSoon.reason === "global_cooldown", "Different banter within global cooldown must be suppressed");
    mgr.update(7.0); // past global cooldown (6.5s) and active line
    const hfOk = mgr.triggerBanter("high_five");
    assert(hfOk.emitted === true, "High-five banter should emit after global cooldown");
    mgr.update(5.0);

    // Test 6: Priority Preemption (CRITICAL Reunion overrides AMBIENT Playful Tug)
    mgr.update(20.0);
    const tug = mgr.triggerBanter("playful_tug", { initiator: "girl" });
    assert(tug.emitted === true && mgr.getActiveSubtitle().priority === PRIORITY.AMBIENT, "Playful tug should be active at AMBIENT priority");
    const blockedAmbient = mgr.triggerBanter("animal_blessing", { biome: "forest" });
    assert(blockedAmbient.suppressed === true, "AMBIENT should not spam over active AMBIENT");
    const reunion = mgr.onSectorEnter(12);
    assert(reunion.emitted === true && mgr.getActiveSubtitle().channel === "reunion_climax", "CRITICAL Reunion Climax must preempt AMBIENT banter");
    const ambientBlockedByCritical = mgr.triggerBanter("tether_taut");
    assert(ambientBlockedByCritical.suppressed === true && ambientBlockedByCritical.reason === "higher_priority_active", "AMBIENT must never interrupt CRITICAL Reunion");
    mgr.update(15.0);

    // Test 7: Shuffle-Bag Deduplication (full pool coverage with zero repeats per cycle & zero back-to-back across refill)
    const seenStorm = [];
    for (let i = 0; i < BANTER_POOLS.storm_survived.length * 2; i++) {
      mgr.update(25.0); // clear all cooldowns
      const res = mgr.triggerBanter("storm_survived");
      assert(res.emitted === true, `Storm banter #${i} should emit`);
      seenStorm.push(res.active.text);
    }
    const firstCycleUnique = new Set(seenStorm.slice(0, BANTER_POOLS.storm_survived.length));
    assert(firstCycleUnique.size === BANTER_POOLS.storm_survived.length, "Full first cycle must play every unique line with zero duplicates");
    for (let i = 1; i < seenStorm.length; i++) {
      assert(seenStorm[i] !== seenStorm[i - 1], "Must never play identical banter line back-to-back across reshuffle");
    }

    // Test 8: Biome-Aware Animal Blessing & Summit Epilogue
    mgr.update(25.0);
    const foxRes = mgr.triggerBanter("animal_blessing", { biome: "forest" });
    assert(foxRes.emitted && /Fox/i.test(foxRes.active.text), "Forest animal blessing must reference Forest Fox");
    mgr.update(25.0);
    const pengRes = mgr.triggerBanter("animal_blessing", { biome: "arctic" });
    assert(pengRes.emitted && /Penguin/i.test(pengRes.active.text), "Arctic animal blessing must reference Scarf Penguin");
    const sumRes = mgr.onSummitClear();
    assert(sumRes.emitted && sumRes.active.channel === "summit_epilogue", "Summit epilogue should emit on victory");

    console.log(
      `[PASS] story_beats_module.js — 8/8 test suites passed ` +
      `(4 chapters, ${KEY_STORY_SECTORS.length * 4} sector beats, ${totalLanterns} Memory Lanterns, ` +
      `${Object.keys(BANTER_POOLS).length} reactive banter pools, ${emittedLog.length} total lines verified).`
    );
  }

  return {
    CHARACTERS,
    PRIORITY,
    KEY_STORY_SECTORS,
    CHAPTERS,
    MEMORY_LANTERNS_BY_ID,
    EVENT_COOLDOWNS,
    EVENT_PRIORITIES,
    BANTER_POOLS,
    StoryBeatManager,
    runSelfTests,
  };
});
