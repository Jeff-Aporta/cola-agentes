# Seguridad

- El servidor escucha en `127.0.0.1` por defecto. Si lo expones, define `COLA_ADMIN_TOKEN` y ponlo detrás de HTTPS.
- Con `COLA_ADMIN_TOKEN` definido, todo `POST` exige `Authorization: Bearer <token>`. Los `GET` (estado, SSE, panel) son de solo lectura y no muestran valores de llaves.
- Las llaves de los proveedores nunca van en la configuración: solo el NOMBRE de la variable de entorno. El comando del agente recibe ese nombre en `{llave}` y lee el valor de su entorno.
- Las llaves SSH se indican por ruta (`llaveSsh`); se usa `BatchMode=yes` (sin contraseñas interactivas).
- `cola.config.json`, `.env`, `datos/` y cualquier archivo de llaves están en `.gitignore`.

Para reportar una vulnerabilidad, abre un aviso privado de seguridad en el repositorio (no un issue público).
