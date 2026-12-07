# Archivo91 — adaptación Firebase de Clonagram

Archivo91 es una adaptación independiente de las pantallas y flujos sociales de Clonagram. Se reimplementó con React + Vite, Firebase Authentication, Cloud Firestore y Firebase Hosting. No usa Next.js, Supabase, Mux ni Vercel.

## Funciones implementadas en esta rama

### Cuenta y perfil
- Registro e inicio de sesión con correo y contraseña.
- Opción de crear cuentas privadas desde el registro; las solicitudes de seguimiento pueden aceptarse o rechazarse.
- Inicio de sesión con Google (debe habilitarse en Firebase Authentication).
- Restablecimiento de contraseña por correo.
- Creación automática del perfil al registrarse con Google.
- Perfiles con nombre de usuario, nombre visible, biografía y avatar; opción de cuenta privada elegida al registrarse.
- Edición del perfil y tema claro/oscuro persistente.

### Publicaciones e interacción
- Feed en tiempo real ordenado por fecha.
- Publicaciones de texto y hasta cinco imágenes comprimidas con desplazamiento horizontal.
- Edición y eliminación de publicaciones propias.
- Me gusta en publicaciones.
- Comentarios, respuestas y me gusta en comentarios.
- Guardado de publicaciones.
- Explorar usuarios, seguir/dejar de seguir, contadores básicos y solicitudes de seguimiento para cuentas privadas.

### Historias y mensajes
- Historias de imagen con visualizaciones y caducidad lógica a las 24 horas (solo cuentas públicas en esta fase).
- Mensajes privados individuales y grupales en tiempo real.
- Adjuntos de una imagen comprimida en mensajes.
- Silenciar conversaciones, marcar como no leídas, renombrar grupos y salir de ellos.
- Conversaciones grupales de hasta 10 participantes.
- Notificaciones de me gusta, comentarios, nuevos seguidores y mensajes.
- Diseño adaptable a escritorio y móvil.

### Seguridad de Firestore
- Los perfiles y las publicaciones se escriben con UID del usuario autenticado.
- Solo el propietario puede editar o eliminar sus publicaciones y perfiles.
- Las reacciones solo pueden añadir o quitar el UID autenticado.
- Solo los participantes pueden leer conversaciones y mensajes.
- Solo el destinatario puede marcar sus notificaciones como leídas.
- Se valida la autoría de las notificaciones con el post, comentario, seguimiento o mensaje correspondiente.
- Las publicaciones privadas solo pueden ser leídas por su propietario o por seguidores aprobados; los comentarios heredan el mismo permiso.
- Las publicaciones privadas solo se consultan desde la cuenta propietaria o desde cuentas con seguimiento aprobado; los comentarios heredan ese permiso.

Las reglas se encuentran en `firestore.rules`.

## Funciones pendientes

Esta rama todavía no es una implementación completa de Instagram ni una copia funcional de las 930 entradas del repositorio original. Aún faltan: carga de vídeos y Reels, llamadas, solicitudes de mensajes, carpetas Principal/General, stickers, notas de voz y llamadas en mensajes, carpetas Principal/General y solicitudes de mensajes, silenciar conversaciones, abandonar y renombrar grupos, cambiar la privacidad de una cuenta después del registro, historias privadas, destacados y archivo de historias, filtros/crop avanzados, etiquetas de personas/colaboradores, ubicación, respuestas avanzadas de historias y otras funciones del proyecto original.

## Límite de medios y plan Spark

Esta versión no utiliza Cloud Storage for Firebase. Desde el 3 de febrero de 2026, Cloud Storage for Firebase requiere el plan Blaze incluso para el bucket predeterminado. Para respetar el requisito de permanecer en Spark, las imágenes pequeñas se comprimen en el navegador y se guardan como datos dentro de documentos de Firestore. El tamaño está limitado para no superar el límite de 1 MiB por documento. Los adjuntos de imagen en mensajes tienen su propio límite de 520.000 caracteres.

El método de guardar imágenes dentro de Firestore es una solución de bajo volumen, no una arquitectura apropiada para una red social grande: consume cuota de documentos y lecturas, y puede agotar la cuota gratuita. Los vídeos no se almacenan en Firestore. Reels de vídeo, llamadas y adjuntos multimedia de mensajes están deshabilitados en esta versión.

Las historias dejan de mostrarse al vencer su marca de tiempo; su eliminación física requiere limpieza manual o una tarea administrativa. No se usa ningún servicio externo para sustituir a Cloud Storage.

## Preparación de Firebase

1. Crea un proyecto Firebase en el plan Spark.
2. En Authentication → Sign-in method, activa **Email/Password**.
3. En Authentication → Sign-in method, activa **Google** si quieres permitir ese acceso. Añade también tu dominio de Hosting en Authentication → Settings → Authorized domains.
4. Crea una base de datos Cloud Firestore en modo nativo.
5. Registra una aplicación web y copia sus valores de configuración.
6. Copia `.env.example` como `.env.local` y rellena las variables `VITE_FIREBASE_*`.
7. Instala dependencias con `npm install` y ejecuta `npm run dev`.
8. Publica las reglas con `firebase deploy --only firestore:rules`.
9. Para publicar la web, ejecuta `npm run build`, `firebase login`, `firebase use --add` y `firebase deploy`.

No publiques con reglas de Firestore abiertas. Las reglas incluidas deben probarse en Firebase Emulator Suite antes de exponer el sitio a usuarios.

## Cuotas Spark

La cuota gratuita de Firestore Standard incluye 1 GiB almacenado, 50.000 lecturas diarias, 20.000 escrituras diarias, 20.000 eliminaciones diarias y 10 GiB de transferencia mensual. Firebase Hosting incluye hasta 10 GB de almacenamiento y 360 MB diarios de transferencia sin costo. Al alcanzar límites, las solicitudes pueden dejar de funcionar hasta el siguiente ciclo. Consulta el consumo real en Firebase Console.

## Desarrollo

```bash
npm install
npm run dev
npm run build
```

El workflow `.github/workflows/build.yml` define una comprobación de build en GitHub Actions. La compilación debe considerarse no verificada hasta que aparezca una ejecución exitosa en la pestaña Actions.

## Licencia y atribución

Esta adaptación toma como base el proyecto [Clonagram](https://github.com/zivavu/Clonagram), publicado bajo licencia MIT. Se conserva el aviso de copyright y el texto de la licencia original en `LICENSE`. Archivo91 no está afiliado a Instagram ni Meta.
