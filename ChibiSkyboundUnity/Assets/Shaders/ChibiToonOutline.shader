Shader "ChibiSkybound/ChibiToonOutline"
{
    Properties
    {
        _MainTex ("Albedo Texture", 2D) = "white" {}
        _Color ("Tint Color", Color) = (1,1,1,1)
        _OutlineColor ("Ink Outline Color", Color) = (0.14, 0.10, 0.16, 1)
        _OutlineWidth ("Outline Width", Range(0.0, 0.04)) = 0.012
        _UseVertexColor ("Use Vertex Color", Float) = 1.0
        _PainterlyTerrain ("Painterly Terrain Mode", Float) = 0.0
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
            #include "UnityCG.cginc"

            struct appdata
            {
                float4 vertex : POSITION;
                float3 normal : NORMAL;
            };

            struct v2f
            {
                float4 pos : SV_POSITION;
            };

            fixed4 _OutlineColor;
            float _OutlineWidth;

            v2f vert(appdata v)
            {
                v2f o;
                float3 expanded = v.vertex.xyz + normalize(v.normal) * _OutlineWidth;
                o.pos = UnityObjectToClipPos(float4(expanded, 1.0));
                return o;
            }

            fixed4 frag(v2f i) : SV_Target
            {
                if (_OutlineWidth <= 0.0001) discard;
                return _OutlineColor;
            }
            ENDCG
        }

        // Pass 2: Stylized Cel-Toon + Painterly Terrain Shading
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
                fixed4 color    : COLOR;
                UNITY_FOG_COORDS(3)
            };

            sampler2D _MainTex;
            float4 _MainTex_ST;
            fixed4 _Color;
            float _UseVertexColor;
            float _PainterlyTerrain;
            float _UnlitMix;

            v2f vert(appdata v)
            {
                v2f o;
                float4 wp = mul(unity_ObjectToWorld, v.vertex);
                o.worldPos = wp.xyz;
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
                fixed3 baseCol = tex.rgb * _Color.rgb;
                if (_UseVertexColor > 0.5)
                {
                    baseCol *= i.color.rgb;
                }

                float3 N = normalize(i.worldNrm);
                float3 V = normalize(_WorldSpaceCameraPos - i.worldPos);
                float3 L = normalize(float3(0.42, 0.86, 0.36));

                if (_PainterlyTerrain > 0.5)
                {
                    float topMask = smoothstep(0.65, 0.92, N.y);
                    float sideMask = 1.0 - abs(N.y);
                    float dapple = sin(i.worldPos.x * 1.15 + sin(i.worldPos.z * 0.95) * 1.6) * cos(i.worldPos.z * 1.05 - i.worldPos.x * 0.45);
                    float tileGrid = smoothstep(0.90, 0.98, abs(sin(i.worldPos.x * 1.57)) * abs(sin(i.worldPos.z * 1.57)));
                    float strata = sin(i.worldPos.y * 3.8 + sin(i.worldPos.x * 0.4 + i.worldPos.z * 0.4) * 1.2);
                    baseCol *= 1.0 + topMask * (dapple * 0.085 - tileGrid * 0.075) + sideMask * (strata * 0.095 - 0.06);
                }

                float ndl = dot(N, L);
                float cel = lerp(smoothstep(-0.22, 0.78, ndl), step(0.18, ndl) * 0.45 + 0.55, 0.28) * 0.46;
                float hemi = 0.5 + 0.5 * N.y;
                float3 amb = lerp(float3(0.46, 0.50, 0.62), float3(0.78, 0.82, 0.86), hemi);
                float rim = pow(1.0 - saturate(dot(N, V)), 3.2) * 0.16;
                float3 litCol = baseCol * (amb + cel) + float3(1.0, 0.97, 0.92) * rim;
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
