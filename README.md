# Archivo91 — adaptación Firebase de Clonagram

Archivo91 es una adaptación de interfaz y flujos sociales del proyecto Clonagram, reimplementada con React + Vite, Firebase Authentication, Cloud Firestore y Firebase Hosting.

## Funciones implementadas en esta rama

- Registro, inicio de sesión, cierre de sesión y restablecimiento de contraseña con Firebase Authentication (correo y contraseña).
- Perfiles públicos con nombre visible, biografía y avatar.
- Feed en tiempo real.
- Publicaciones de texto e imágenes comprimidas.
- Me gusta, comentarios y guardado de publicaciones.
- Seguimiento, contadores de seguidores y sugerencias de cuentas.
- Historias con imagen, visualizaciones y caducidad lógica a las 24 horas.
- Mensajes privados individuales en tiempo real.
- Notificaciones de me gusta, comentarios, seguidores y mensajes.
- Diseño adaptable a escritorio y móvil.
- Reglas de seguridad de Firestore para las colecciones utilizadas.

## Límite de medios y plan Spark

Esta versión no utiliza Cloud Storage for Firebase. Desde el 3 de febrero de 2026, Cloud Storage for Firebase requiere el plan Blaze incluso para el bucket predeterminado. Para respetar el requisito de permanecer en Spark, las fotos pequeñas se comprimen en el navegador y se guardan como datos dentro de documentos de Firestore. El tamaño está limitado para no superar el límite de 1 MiB por documento.

No están implementados los Reels de vídeo, llamadas, grupos de chat, solicitudes de mensajes, filtros avanzados, carruseles de varias fotos, respuestas a comentarios, destacados ni archivo de historias. Tampoco se usa Mux, Supabase, Vercel ni almacenamiento externo. Las historias dejan de mostrarse al vencer su marca de tiempo; su eliminación física requiere limpieza manual o una tarea administrativa.

## Preparación de Firebase

1. Crea un proyecto Firebase en el plan Spark.
2. En Authentication → Sign-in method, activa Email/Password.
3. Crea una base de datos Cloud Firestore en modo nativo.
4. Registra una aplicación web y copia sus valores de configuración.
5. Copia `.env.example` como `.env.local` y rellena las variables `VITE_FIREBASE_*`.
6. Instala dependencias con `npm install` y ejecuta `npm run dev`.
7. Publica las reglas con `firebase deploy --only firestore:rules`.
8. Para publicar la web, ejecuta `npm run build`, `firebase login`, `firebase use --add` y `firebase deploy`.

No publiques con reglas de Firestore abiertas. Las reglas incluidas deben probarse en Firebase Emulator Suite antes de exponer el sitio a usuarios.

## Cuotas Spark

Firestore Standard ofrece cuotas sin costo que incluyen 1 GiB almacenado, 50.000 lecturas diarias, 20.000 escrituras diarias, 20.000 eliminaciones diarias y 10 GiB de transferencia mensual. Firebase Hosting incluye hasta 10 GB de almacenamiento y 360 MB diarios de transferencia sin costo. En Spark, al alcanzar límites las solicitudes pueden dejar de funcionar hasta el siguiente ciclo. Consulta siempre la consola de Firebase para ver el consumo real.

## Desarrollo

```bash
npm install
npm run dev
npm run build
```

## Licencia y atribución

Esta adaptación toma como base el proyecto [Clonagram](https://github.com/zivavu/Clonagram), publicado bajo licencia MIT. Se conserva el aviso de copyright y el texto de la licencia original en `LICENSE`. Archivo91 no está afiliado con Instagram ni Meta.
