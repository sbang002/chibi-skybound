Shader "ChibiSkybound/SkyboundSkybox"
{
    Properties
    {
        _ZenithColor ("Zenith Color", Color) = (0.28, 0.62, 0.96, 1)
        _HorizonColor ("Horizon Color", Color) = (0.86, 0.95, 1.0, 1)
        _GroundColor ("Lower Sky / Mist Color", Color) = (0.72, 0.88, 0.96, 1)
        _SunColor ("Sun Color", Color) = (1.0, 0.96, 0.82, 1)
        _SunDir ("Sun Direction", Vector) = (0.48, 0.42, -0.76, 0)
        _CloudTint ("Cloud Tint", Color) = (1.0, 0.99, 0.96, 1)
    }
    SubShader
    {
        Tags { "Queue"="Background" "RenderType"="Background" "PreviewType"="Skybox" }
        Cull Off
        ZWrite Off

        Pass
        {
            CGPROGRAM
            #pragma vertex vert
            #pragma fragment frag
            #include "UnityCG.cginc"

            struct appdata
            {
                float4 vertex : POSITION;
            };

            struct v2f
            {
                float4 pos : SV_POSITION;
                float3 dir : TEXCOORD0;
            };

            fixed4 _ZenithColor;
            fixed4 _HorizonColor;
            fixed4 _GroundColor;
            fixed4 _SunColor;
            float4 _SunDir;
            fixed4 _CloudTint;

            float hash21(float2 p)
            {
                p = frac(p * float2(127.1, 311.7));
                p += dot(p, p + 34.5);
                return frac(p.x * p.y);
            }

            float vnoise(float2 p)
            {
                float2 i = floor(p);
                float2 f = frac(p);
                f = f * f * (3.0 - 2.0 * f);
                float a = hash21(i);
                float b = hash21(i + float2(1.0, 0.0));
                float c = hash21(i + float2(0.0, 1.0));
                float d = hash21(i + float2(1.0, 1.0));
                return lerp(lerp(a, b, f.x), lerp(c, d, f.x), f.y);
            }

            float fbm(float2 p)
            {
                float v = 0.0;
                float a = 0.5;
                for (int i = 0; i < 4; i++)
                {
                    v += a * vnoise(p);
                    p = p * 2.05 + float2(11.3, 5.7);
                    a *= 0.5;
                }
                return v;
            }

            v2f vert(appdata v)
            {
                v2f o;
                o.pos = UnityObjectToClipPos(v.vertex);
                o.dir = v.vertex.xyz;
                return o;
            }

            fixed4 frag(v2f i) : SV_Target
            {
                float3 d = normalize(i.dir);
                float y = d.y;

                // Rich atmospheric sky gradient: zenith -> bright pastel horizon -> soft lower cloud mist
                float3 sky = (y >= 0.0)
                    ? lerp(_HorizonColor.rgb, _ZenithColor.rgb, pow(saturate(y), 0.52))
                    : lerp(_HorizonColor.rgb, _GroundColor.rgb, pow(saturate(-y), 0.65));

                // Subtle warm horizon band
                float horizonGlow = exp(-abs(y) * 7.5);
                sky = lerp(sky, _SunColor.rgb * 0.96, horizonGlow * 0.22);

                // Sun disc + dreamy golden bloom
                float3 sunDir = normalize(_SunDir.xyz);
                float sunDot = saturate(dot(d, sunDir));
                float sunDisc = smoothstep(0.9965, 0.9985, sunDot);
                float sunHalo = pow(sunDot, 14.0) * 0.42 + pow(sunDot, 120.0) * 0.55;
                sky += _SunColor.rgb * (sunDisc * 0.95 + sunHalo);

                // Soft painterly high-altitude sky clouds (strictly high in the sky, never blocking gameplay!)
                if (y > 0.04)
                {
                    float2 cloudUV = d.xz / (y + 0.22) * 1.45 + float2(_Time.y * 0.008, _Time.y * 0.004);
                    float c1 = fbm(cloudUV);
                    float c2 = fbm(cloudUV * 2.1 + float2(3.4, -2.1));
                    float cloudMask = smoothstep(0.48, 0.72, c1 * 0.72 + c2 * 0.28);
                    cloudMask *= smoothstep(0.04, 0.22, y) * smoothstep(0.92, 0.40, y);

                    // Warm sunlit cloud rims vs soft lavender undersides
                    float3 cloudShadow = lerp(_HorizonColor.rgb, _ZenithColor.rgb, 0.32) * 0.92;
                    float3 cloudCol = lerp(cloudShadow, _CloudTint.rgb, smoothstep(0.45, 0.78, c1 + sunDot * 0.18));
                    sky = lerp(sky, cloudCol, cloudMask * 0.78);
                }

                return fixed4(sky, 1.0);
            }
            ENDCG
        }
    }
    Fallback Off
}
