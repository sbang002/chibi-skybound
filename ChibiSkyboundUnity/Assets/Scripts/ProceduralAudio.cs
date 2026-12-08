using UnityEngine;

namespace ChibiSkybound
{
    /// <summary>
    /// Zero-asset procedural WebAudio-inspired synthesizer for SFX and per-biome pentatonic music.
    /// Harmonizes a warm fifth when Girl and Boy reunite in the Convergence Temple!
    /// </summary>
    public class ProceduralAudio : MonoBehaviour
    {
        public static ProceduralAudio Instance { get; private set; }
        public bool Muted { get; set; }

        private AudioSource _sfxSource;
        private float _musicTimer = 1.2f;
        private int _musicStep;

        private static readonly float[][] BiomeScales =
        {
            new[] { 261.63f, 293.66f, 329.63f, 392.00f, 440.00f, 523.25f }, // Forest
            new[] { 220.00f, 261.63f, 293.66f, 329.63f, 392.00f, 440.00f }, // Desert
            new[] { 523.25f, 587.33f, 659.25f, 783.99f, 880.00f, 1046.5f }, // Arctic
            new[] { 293.66f, 329.63f, 392.00f, 440.00f, 523.25f, 587.33f }, // Ocean
        };

        private void Awake()
        {
            Instance = this;
            _sfxSource = gameObject.AddComponent<AudioSource>();
            _sfxSource.playOnAwake = false;
        }

        public void TickMusic(float dt, BiomeId biome, bool reunited, bool playing)
        {
            if (Muted || !playing) return;
            _musicTimer -= dt;
            if (_musicTimer > 0f) return;

            var scale = BiomeScales[(int)biome % BiomeScales.Length];
            float note = scale[(_musicStep * 2 + (_musicStep % 3)) % scale.Length];
            PlayTone(note, note * 1.003f, 0.55f, 0.05f);
            if (reunited) PlayTone(note * 1.5f, note * 1.503f, 0.65f, 0.04f);

            _musicStep++;
            _musicTimer = reunited ? 0.68f : 0.92f;
        }

        public void PlayJump()    => PlayTone(340f, 680f, 0.14f, 0.14f);
        public void PlayDash()    => PlayTone(440f, 960f, 0.16f, 0.16f);
        public void PlayAnchor()  => PlayTone(190f, 110f, 0.22f, 0.18f);
        public void PlayUnlock()  => PlayChord(new[] { 523.25f, 659.25f, 783.99f, 1046.5f }, 0.22f, 0.14f);
        public void PlayStar()    => PlayTone(784f, 1175f, 0.12f, 0.14f);
        public void PlayCritter() => PlayChord(new[] { 659.25f, 880f, 1046.5f }, 0.16f, 0.13f);
        public void PlayHurt()    => PlayTone(240f, 120f, 0.22f, 0.16f);
        public void PlayWin()     => PlayChord(new[] { 523.25f, 659.25f, 783.99f, 1046.5f, 1318.5f }, 0.35f, 0.16f);

        public void PlayChord(float[] freqs, float dur, float vol)
        {
            if (Muted) return;
            foreach (float f in freqs) PlayTone(f, f * 1.01f, dur, vol * 0.65f);
        }

        public void PlayTone(float fStart, float fEnd, float duration, float volume)
        {
            if (Muted || _sfxSource == null) return;
            const int sampleRate = 22050;
            int samples = Mathf.Max(1, Mathf.RoundToInt(sampleRate * duration));
            var clip = AudioClip.Create("Tone", samples, 1, sampleRate, false);
            var data = new float[samples];
            float phase = 0f;
            for (int i = 0; i < samples; i++)
            {
                float t = i / (float)samples;
                float freq = Mathf.Lerp(fStart, fEnd, t);
                phase += 2f * Mathf.PI * freq / sampleRate;
                float env = Mathf.Sin(Mathf.Min(1f, t * 14f) * Mathf.PI * 0.5f) * Mathf.Pow(1f - t, 1.8f);
                data[i] = Mathf.Sin(phase) * env * volume;
            }
            clip.SetData(data, 0);
            _sfxSource.PlayOneShot(clip);
        }
    }
}
