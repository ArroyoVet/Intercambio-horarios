# Intercambio de regalos

Web para que el grupo elija el mejor horario para el intercambio de regalos de fin de año
(del 22 de diciembre de 2026 al 5 de enero de 2027, de 12 pm a 12 am).

- Acceso con Google; cada persona solo puede cambiar sus propios datos.
- Mapa de coincidencias por niveles y lista de los mejores momentos.
- Lista de deseos, propuesta de monto y sorteo de amigo secreto.
- Solo quien organiza ve las propuestas de monto y puede hacer el sorteo.

Hecho con HTML, CSS y JavaScript sin frameworks, y una función en Vercel (`api/data.js`)
que guarda los datos en Vercel Blob privado.

## Configuración

- El Client ID web de Google va en `api/data.js` (o en la variable `GOOGLE_CLIENT_ID`).
- Las sesiones se guardan en Blob como hash de un token aleatorio; no hace falta ninguna clave secreta.

## Pruebas

```
npm test
```
