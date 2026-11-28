# Exportador de comentarios de Instagram

App en Next.js para pegar URLs de reels/videos públicos de Instagram, ver sus comentarios (incluidas
las respuestas a comentarios) en un dashboard y exportarlos a CSV. Pensada para desplegarse en
Vercel.

## ⚠️ Aviso importante

Instagram **no ofrece una API oficial** para leer comentarios de publicaciones de terceros. Esta
app usa un endpoint interno no documentado de Instagram, lo cual:

- **Viola los Términos de Servicio de Instagram** si se usa sin su autorización — úsalo bajo tu
  propio criterio y responsabilidad (por ejemplo, solo sobre tus propias publicaciones o con
  fines de investigación/moderación legítimos).
- **Puede dejar de funcionar en cualquier momento** sin aviso, si Instagram cambia su API interna.
- **Requiere una sesión autenticada** para funcionar de forma confiable. Sin ella, Instagram
  bloquea casi todas las lecturas de comentarios desde IPs de datacenter (como las de Vercel).
- Si usas la cookie de sesión de tu propia cuenta de Instagram, esa cuenta corre riesgo de ser
  limitada o bloqueada temporalmente por actividad automatizada. No uses una cuenta que no puedas
  permitirte perder temporalmente.

Si más adelante prefieres una vía 100% oficial y estable, la alternativa es usar la
[Instagram Graph API](https://developers.facebook.com/docs/instagram-api) de Meta, pero esa solo
da acceso a comentarios de publicaciones de **tu propia cuenta** Business/Creator.

## Cómo obtener `IG_SESSIONID`

### Opción automática (recomendada)

```bash
npm run get-session
```

Esto abre un navegador real apuntando a instagram.com. Iniciá sesión ahí normalmente (con tu
2FA si tenés). El script nunca ve ni guarda tu contraseña — la escribís directo en la página real
de Instagram. En cuanto detecta el login, extrae las cookies necesarias y las escribe en
`.env.local` automáticamente, y las imprime en la terminal para que las copies a Vercel.

### Opción manual

1. Inicia sesión en instagram.com desde Chrome/Firefox con la cuenta que quieras usar.
2. Abre las herramientas de desarrollador → pestaña **Application/Storage** → **Cookies** →
   `https://www.instagram.com`.
3. Copia el valor de la cookie `sessionid` (y opcionalmente `ds_user_id` y `csrftoken`).

En ambos casos: nunca compartas estos valores, equivalen a estar logueado en esa cuenta.

### Pegar la sesión desde la app

Cuando la sesión vence, no hace falta tocar Vercel: en la pestaña "Por enlace", abrí el panel
**"Sesión de Instagram" → "Pegar sesión nueva"** y pegá el valor de `sessionid` (o la cookie
completa `sessionid=...; ds_user_id=...; csrftoken=...`). La app la comprueba con Instagram, la
guarda cifrada en una cookie de ese navegador y la usa antes que `IG_SESSIONID`. Para cifrarla
necesita `SESSION_SECRET` (o `INSTAGRAM_APP_SECRET`) en las variables de entorno.

## Desarrollo local

```bash
npm install
cp .env.example .env.local   # y pega ahí tu IG_SESSIONID
npm run dev
```

Abre http://localhost:3000.

## Despliegue en Vercel

1. Sube este proyecto a un repositorio de GitHub (tú mismo, desde tu cuenta).
2. En [vercel.com](https://vercel.com), "Add New… → Project" e importa el repo.
3. En **Settings → Environment Variables**, agrega `IG_SESSIONID` (y opcionalmente
   `IG_DS_USER_ID` / `IG_CSRFTOKEN`).
4. Deploy.

Cuando la sesión expire, corré `npm run get-session` de nuevo y después `npm run push-session` para
subir los valores nuevos a Vercel (production y preview) automáticamente vía su CLI — te pide loguearte
la primera vez (`npx vercel login`) y vincular el proyecto (`npx vercel link`).

## Cómo funciona

- `lib/instagram.ts`: convierte el shortcode del URL en un `media_id` (algoritmo público, sin red)
  y pagina comentarios desde el endpoint web `www.instagram.com/api/v1/media/{id}/comments/`
  usando la cookie de sesión configurada. Para cada comentario con más respuestas de las que trae
  el preview, pagina también `.../comments/{id}/child_comments/` para traerlas todas. Si no hay
  sesión configurada, intenta un modo anónimo best-effort que rara vez trae resultados completos.
- `app/api/comments/route.ts`: trae una tanda de comentarios de un video (~50s por pedido, para no
  exceder el límite de función serverless) y devuelve un cursor; la app sigue pidiendo tandas hasta
  traer todos los comentarios, sin tope por video.
- `app/page.tsx`: UI para pegar URLs, ver el dashboard de resultados (respuestas indentadas y
  marcadas con un ícono), analizar/filtrar los comentarios y exportarlos.
- `lib/export.ts`: generación del CSV y del PDF.

## Conectar tu propia cuenta (pestaña "Mi cuenta")

Además de extraer comentarios por enlace (de cualquier cuenta), podés conectar tu cuenta de
Instagram con la API oficial de Meta, elegir tus publicaciones en una grilla y extraer todos sus
comentarios, **incluidos los que ocultaste** (aparecen marcados como "Oculto"). Sin cookies ni
métodos no oficiales.

Límites de la API oficial:

- Solo cuentas **profesionales** (Empresa o Creador). El cambio es gratis en Instagram →
  Configuración → Tipo de cuenta.
- Solo da acceso a las publicaciones de la cuenta conectada.
- Los comentarios **eliminados no se pueden recuperar**: Instagram los borra y ninguna API los
  devuelve.

### Configuración (una sola vez)

1. Entrá a [developers.facebook.com](https://developers.facebook.com/apps), creá una app y agregá
   el producto **Instagram** → **"API setup with Instagram login"**.
2. En **"Set up Instagram business login"**, agregá como URL de redireccionamiento
   `https://<tu-dominio>/api/ig/callback` (por ejemplo la URL de Vercel). Meta exige HTTPS.
3. Mientras la app esté en modo desarrollo, agregá tu cuenta de Instagram en **Roles → Instagram
   testers** y aceptá la invitación desde Instagram (Configuración → Apps y sitios web).
4. Copiá el **Instagram app ID** y el **Instagram app secret** (de la sección de Instagram, no los
   de Facebook) a las variables de entorno `INSTAGRAM_APP_ID` e `INSTAGRAM_APP_SECRET` (en
   `.env.local` y en Vercel). Opcionalmente, definí `SESSION_SECRET` con un texto largo al azar.
5. En la app, abrí **Mi cuenta → Conectar mi Instagram** y aceptá los permisos.

### Alternativa: "Inicio de sesión con Facebook para empresas"

Si configuraste la app con **Facebook Login for Business** (la URL de login es
`facebook.com/dialog/oauth?...&config_id=...`), la app también funciona así: entrás con Facebook y
se usa la cuenta de Instagram profesional vinculada a tu página de Facebook.

1. Variables de entorno: `INSTAGRAM_APP_ID` = ID de la app de Facebook, `INSTAGRAM_APP_SECRET` =
   clave secreta de la app (Configuración → Básica) y `META_LOGIN_CONFIG_ID` = el `config_id`.
2. La configuración de inicio de sesión tiene que incluir los permisos `instagram_basic`,
   `instagram_manage_comments`, `pages_show_list` y `pages_read_engagement`.
3. En **Inicio de sesión con Facebook para empresas → Configuración**, agregá
   `https://<tu-dominio>/api/ig/callback` en **URI de redireccionamiento de OAuth válidos**.
4. Tu Instagram tiene que estar vinculado a una página de Facebook, y al conectar tenés que elegir
   esa página y esa cuenta de Instagram.

El token de acceso se guarda cifrado en una cookie del navegador (dura 60 días y se renueva solo
mientras uses la app). "Desconectar" lo borra.

## Análisis de sentimiento y filtros por tema

Después de obtener los comentarios aparece el panel **Análisis y filtros**:

- **Positivos / negativos / neutrales**: cada comentario se clasifica por sentimiento. Podés filtrar
  la vista por sentimiento y ver las estadísticas (cantidad y porcentaje de cada uno).
- **Filtros personalizados**: agregá tus propios temas con un nombre y una descripción en lenguaje
  natural (por ejemplo *Precio* → "preguntan cuánto cuesta o por promociones"). Cada comentario se
  etiqueta con los temas que trata y podés filtrar por tema.
- **Exportación**: el CSV y el PDF respetan los filtros activos y agregan las columnas de
  sentimiento y temas. El PDF incluye además una página de estadísticas (sentimiento general, por
  video y por tema) y una sección por cada filtro con los comentarios que tratan ese tema.

La clasificación usa Gemini de Google (`app/api/analyze/route.ts`, modelo `gemini-flash-lite-latest`
por defecto; se puede cambiar con `GEMINI_MODEL`) si configurás `GEMINI_API_KEY` (en `.env.local` y en
las variables de entorno de Vercel). La key se obtiene gratis en https://aistudio.google.com/apikey;
el plan gratuito tiene límites de pedidos por minuto y por día. Además de clasificar cada comentario, Gemini
escribe un análisis de la conversación (resumen, qué opina la audiencia, temas recurrentes, puntos
fuertes, críticas y recomendaciones) que se incluye en el PDF. Al exportar el PDF, si los comentarios
todavía no se analizaron, se analizan automáticamente para que el reporte incluya el sentimiento. Sin
la key, la app usa un análisis local por palabras clave y emojis (`lib/analysis.ts`), gratuito pero
bastante menos preciso.

## Límites conocidos

- Máximo 10 URLs por vez. No hay tope de comentarios por video (salvo uno de seguridad de 20.000),
  pero publicaciones muy grandes tardan más porque se leen en tandas.
- El contador que muestra Instagram suele ser algo mayor que lo que se puede leer: no incluye la
  diferencia de comentarios ocultos, filtrados como spam o borrados.
- Los reels/videos privados nunca serán accesibles salvo que la cuenta autenticada los siga y
  tenga permiso.
- Instagram puede exigir verificación (challenge) a la sesión si detecta actividad inusual; en ese
  caso hay que volver a iniciar sesión manualmente en el navegador y refrescar `IG_SESSIONID`.
