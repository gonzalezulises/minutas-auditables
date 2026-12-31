# Minutas auditables

La IA propone la minuta de una reunión, cada punto cita la frase que lo respalda y una persona lo aprueba. Cada cambio queda en un registro encadenado.

**[Abrir la demo](https://gonzalezulises.github.io/minutas-auditables/)** · La reunión es ficticia y la propuesta trae errores a propósito.

![Minutas auditables](public/og.png)

## Cómo funciona

1. **Propone:** Claude separa decisiones, compromisos y temas pendientes, con la frase literal de cada uno.
2. **Contrasta:** el programa busca la cita en la transcripción y comprueba que diga las mismas cifras y la misma fecha.
3. **Revisa una persona:** un punto con observaciones no se puede aprobar hasta corregirlo o descartarlo.
4. **Registra:** cada cambio lleva una huella SHA-256 calculada con el anterior. La primera sale de la transcripción.
5. **Cierra:** la minuta final incluye los puntos aprobados, sus citas y el sello del registro.

## Usarlo

```bash
npm ci
ant auth login   # o define ANTHROPIC_API_KEY; la CLI ant se instala desde https://platform.claude.com/docs/en/cli-sdks-libraries/cli/quickstart
node src/cli.ts ejemplos/comite.txt minuta.json
```

Luego abre `minuta.json` con «Abrir una minuta guardada». El archivo se lee en el navegador y no se envía a ningún servidor. La transcripción sí se envía a la API de Claude al crear la propuesta. Necesita Node 24.

El modelo es Claude Opus 5.6, que exige retención de datos de 30 días. Se cambia en `src/claude.ts`.

## Límites

- Se comprueban la cita, las cifras y las fechas. Que el texto resuma bien la cita lo decide quien revisa.
- El registro detecta cambios sueltos. Quien rehaga la cadena completa obtiene otro sello: compáralo con el de la minuta que se entregó.
- El nombre de quien revisa no está autenticado.
- La demo del navegador no llama a Claude: su propuesta está escrita de antemano.

## Desarrollo

```bash
npm run dev      # abre la demo en local
npm run check    # pruebas, tipos y compilación
```

## Licencia

MIT. Las tipografías de `public/fonts` conservan su licencia OFL.
