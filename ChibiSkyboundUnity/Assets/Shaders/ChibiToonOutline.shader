Shader "ChibiSkybound/ChibiToonOutline"
{
    Properties
    {
        _MainTex ("Albedo Texture", 2D) = "white" {}
        _Color ("Top / Main Tint Color", Color) = (1,1,1,1)
        _SideColor ("Cliff Side Color", Color) = (0.48, 0.36, 0.26, 1)
        _OutlineColor ("Ink Outline Color", Color) = (0.14, 0.10, 0.18, 1)
        _OutlineWidth ("Outline Width", Range(0.0, 0.04)) = 0.012
        _UseVertexColor ("Use Vertex Color", Float) = 1.0
        _PainterlyTerrain ("Painterly Terrain Mode", Float) = 0.0
        _WaterMode ("Animated Water/Trap Mode", Float) = 0.0
        _UnlitMix ("Unlit Mix", Range(0.0, 1.0)) = 0.0
    }
    SubShader
    {
        Tags { "RenderType"="Opaque" "Queue"="Geometry" }

        // Pass 1: Inverted-Hull Ink Outline (skipped when _OutlineWidth <= 0.0001)
        Pass
        {
            Name "OUTLINE"
            Cull Front
            ZWrite On

            CGPROGRAM
            #pragma vertex vert
            #pragma fragment frag
            #pragma multi_compile_fog
            #include "UnityCG.cginc"

            struct appdata
            {
                float4 vertex : POSITION;
                float3 normal : NORMAL;
            };

            struct v2f
            {
                float4 pos : SV_POSITION;
                UNITY_FOG_COORDS(0)
            };

            fixed4 _OutlineColor;
            float _OutlineWidth;

            v2f vert(appdata v)
            {
                v2f o;
                float3 expanded = v.vertex.xyz + normalize(v.normal) * _OutlineWidth;
                o.pos = UnityObjectToClipPos(float4(expanded, 1.0));
                UNITY_TRANSFER_FOG(o, o.pos);
                return o;
            }

            fixed4 frag(v2f i) : SV_Target
            {
                if (_OutlineWidth <= 0.0001) discard;
                fixed4 col = _OutlineColor;
                UNITY_APPLY_FOG(i.fogCoord, col);
                return col;
            }
            ENDCG
        }

        // Pass 2: Ghibli-Inspired Stylized Cel-Toon + Tri-Planar Painterly Environment Shading
        Pass
        {
            Name "TOON"
            Cull Back
            ZWrite On

            CGPROGRAM
            #pragma vertex vert
            #pragma fragment frag
            #pragma multi_compile_fog
            #include "UnityCG.cginc"

            struct appdata
            {
                float4 vertex : POSITION;
                float3 normal : NORMAL;
                float2 uv     : TEXCOORD0;
                fixed4 color  : COLOR;
            };

            struct v2f
            {
                float4 pos      : SV_POSITION;
                float2 uv       : TEXCOORD0;
                float3 worldNrm : TEXCOORD1;
                float3 worldPos : TEXCOORD2;
                float3 localPos : TEXCOORD3;
                fixed4 color    : COLOR;
                UNITY_FOG_COORDS(4)
            };

            sampler2D _MainTex;
            float4 _MainTex_ST;
            fixed4 _Color;
            fixed4 _SideColor;
            float _UseVertexColor;
            float _PainterlyTerrain;
            float _WaterMode;
            float _UnlitMix;

            // Smooth 2D value noise for organic painterly brush strokes (no repeating dot grids!)
            float hash21(float2 p)
            {
                p = frac(p * float2(123.34, 456.21));
                p += dot(p, p + 45.32);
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
                float amp = 0.5;
                for (int k = 0; k < 3; k++)
                {
                    v += amp * vnoise(p);
                    p = p * 2.07 + float2(13.7, 7.3);
                    amp *= 0.5;
                }
                return v;
            }

            v2f vert(appdata v)
            {
                v2f o;
                float4 wp = mul(unity_ObjectToWorld, v.vertex);
                o.worldPos = wp.xyz;
                o.localPos = v.vertex.xyz;
                o.worldNrm = UnityObjectToWorldNormal(v.normal);
                o.pos = UnityObjectToClipPos(v.vertex);
                o.uv = TRANSFORM_TEX(v.uv, _MainTex);
                o.color = v.color;
                UNITY_TRANSFER_FOG(o, o.pos);
                return o;
            }

            fixed4 frag(v2f i) : SV_Target
            {
                fixed4 tex = tex2D(_MainTex, i.uv);
                float3 baseCol = tex.rgb * _Color.rgb;
                if (_UseVertexColor > 0.5)
                {
                    baseCol *= i.color.rgb;
                }

                float3 N = normalize(i.worldNrm);
                float3 V = normalize(_WorldSpaceCameraPos - i.worldPos);
                // Warm golden sun direction
                float3 L = normalize(float3(0.48, 0.82, 0.34));
                float3 H = normalize(L + V);

                if (_WaterMode > 0.5)
                {
                    // Animated stylized water / swamp / quicksand ripples
                    float t = _Time.y;
                    float w1 = fbm(i.worldPos.xz * 0.22 + float2(t * 0.16, t * 0.11));
                    float w2 = fbm(i.worldPos.xz * 0.45 - float2(t * 0.21, -t * 0.13));
                    float ripple = w1 * 0.6 + w2 * 0.4;
                    float foam = smoothstep(0.68, 0.80, ripple);
                    float3 deepCol = baseCol * 0.72;
                    float3 brightCol = baseCol * 1.28 + float3(0.08, 0.14, 0.16);
                    baseCol = lerp(deepCol, brightCol, smoothstep(0.30, 0.72, ripple));
                    baseCol = lerp(baseCol, float3(0.92, 0.98, 1.0), foam * 0.35);
                }
                else if (_PainterlyTerrain > 0.5)
                {
                    float topMask  = smoothstep(0.55, 0.85, N.y);
                    float botMask  = smoothstep(-0.35, -0.75, N.y);
                    float sideMask = saturate(1.0 - topMask - botMask);

                    // Painterly sunlit meadow / sandstone top texture
                    float macroPatch = fbm(i.worldPos.xz * 0.14);
                    float microStroke = fbm(i.worldPos.xz * 0.85 + float2(macroPatch * 1.8, -macroPatch * 1.4));
                    float bladeDetail = vnoise(i.worldPos.xz * 2.8);

                    // Warm sun-dappled variation on top surfaces
                    float3 sunTint = lerp(baseCol * 0.86, baseCol * 1.14 + float3(0.05, 0.05, 0.01), smoothstep(0.28, 0.76, macroPatch));
                    sunTint *= lerp(0.93, 1.07, microStroke);
                    sunTint *= lerp(0.96, 1.04, bladeDetail);

                    // Subtle darkened bevel edge near cube rim for crisp architectural readability
                    float edgeDist = max(abs(i.localPos.x), abs(i.localPos.z));
                    float rimHighlight = smoothstep(0.42, 0.495, edgeDist);
                    sunTint = lerp(sunTint, sunTint * 1.10 + float3(0.04, 0.04, 0.02), rimHighlight * 0.55);

                    // Crisp layered geological rock strata on vertical cliff faces
                    float2 sideUV = float2((i.worldPos.x + i.worldPos.z) * 0.28, i.worldPos.y * 0.55);
                    float strataNoise = fbm(sideUV * 1.8);
                    float rawBand = sin(i.worldPos.y * 2.2 + strataNoise * 3.4) * 0.5 + 0.5;
                    float bands = smoothstep(0.28, 0.72, rawBand);
                    float cracks = smoothstep(0.32, 0.70, fbm(float2((i.worldPos.x - i.worldPos.z) * 0.75, i.worldPos.y * 0.42)));
                    float3 cliffCol = _SideColor.rgb * lerp(0.70, 1.22, bands) * lerp(0.80, 1.10, cracks);

                    // Lush overhanging top-lip moss/grass fringe at the top of side walls
                    float topLip = smoothstep(0.38, 0.495, i.localPos.y + (strataNoise - 0.5) * 0.06);
                    cliffCol = lerp(cliffCol, baseCol * 0.90, topLip * 0.88);

                    // Darker underside AO on bottom faces of floating islands
                    float3 underCol = _SideColor.rgb * 0.58;

                    baseCol = sunTint * topMask + cliffCol * sideMask + underCol * botMask;
                }

                // Stylized 2-band cel shading with warm golden sunlight + cool sky shadow fill
                float ndl = dot(N, L);
                float celBand = smoothstep(-0.08, 0.22, ndl);
                float softWrap = smoothstep(-0.35, 0.85, ndl);
                float lightFactor = lerp(softWrap, celBand, 0.48);

                float3 shadowColor = float3(0.56, 0.62, 0.78); // Cool pastel sky shadow
                float3 sunColor    = float3(1.16, 1.11, 1.00); // Warm sunlit highlight
                float3 hemiAmb     = lerp(float3(0.14, 0.16, 0.24), float3(0.22, 0.24, 0.26), 0.5 + 0.5 * N.y);

                float3 lighting = lerp(shadowColor, sunColor, lightFactor) + hemiAmb * 0.35;

                // Subtle Fresnel sky rim light so silhouettes pop cleanly
                float fresnel = pow(1.0 - saturate(dot(N, V)), 3.2);
                float3 rimCol = lerp(float3(0.82, 0.92, 1.0), float3(1.0, 0.96, 0.85), saturate(ndl * 0.5 + 0.5));
                float rimAmt = (_PainterlyTerrain > 0.5) ? 0.14 : 0.20;

                // Soft stylized specular sheen on water / shiny surfaces
                float spec = pow(saturate(dot(N, H)), 28.0) * (_WaterMode > 0.5 ? 0.55 : 0.06);

                float3 litCol = baseCol * lighting + rimCol * (fresnel * rimAmt) + float3(1.0, 0.97, 0.90) * spec;
                float3 finalCol = lerp(litCol, baseCol, _UnlitMix);

                fixed4 col = fixed4(finalCol, _Color.a);
                UNITY_APPLY_FOG(i.fogCoord, col);
                return col;
            }
            ENDCG
        }
    }
    FallBack "Standard"
}
