# Análisis de asignaciones

Página en React + Vite que lee el Excel diario, calcula las métricas y las guarda en
una hoja de Google Sheets usando Google Apps Script como API. Sin Google Cloud, sin
tarjeta, sin servidor.

```
Excel ──▶ navegador (calcula métricas) ──▶ Apps Script ──▶ Google Sheets
                                                            ├─ Detalle   (filas del día)
                                                            └─ Historico (una fila por fecha)
```

## 1. Configurar la hoja y el script

1. En la hoja de Google Sheets: **Extensiones → Apps Script**.
2. Borra el contenido de `Código.gs` y pega todo `apps-script/Code.gs`. Guarda.
3. **Configuración del proyecto → Propiedades de script**: crea `CLAVE_API` con tu clave secreta.
4. **Implementar → Nueva implementación → Aplicación web**:
   - Ejecutar como: **Yo**
   - Quién tiene acceso: **Cualquier persona**
   - Autoriza los permisos (verás el aviso de “app no verificada”: es tu propio script,
     entra por *Configuración avanzada*).
5. Copia la **URL de la aplicación web** (termina en `/exec`).

> Cada vez que cambies `Code.gs` hay que publicar una **nueva versión**
> (Implementar → Gestionar implementaciones → editar → Versión nueva). Si no, la URL
> sigue sirviendo el código anterior.

Las pestañas `Detalle` e `Historico` se crean solas si no existen.

## 2. Configurar y correr la página

```bash
npm install
cp .env.example .env     # completa URL y clave
npm run dev
```

`.env` necesita:

| Variable | Valor |
|---|---|
| `VITE_APPS_SCRIPT_URL` | URL `/exec` del paso anterior |
| `VITE_CLAVE_API` | la misma clave que `CLAVE_API` |
| `VITE_TIPO_TRABAJO` | tipo de trabajo a analizar (opcional) |

## Cómo funciona la carga

- Las columnas del Excel se buscan **por nombre**, no por posición. Obligatorias: Región,
  Localidad, Estado, Tipo de trabajo. Opcionales: Unidad Operativa / UT y las de coordenadas.
- El detalle se escribe primero en una pestaña temporal (`Detalle_nuevo`) y solo reemplaza
  a `Detalle` cuando llegaron todas las filas. Si algo falla a medias, el detalle anterior
  queda intacto.
- El histórico guarda una fila por fecha; volver a cargar la misma fecha la reemplaza.
- Google Sheets admite 10 millones de celdas por archivo (contando todas las pestañas).
  La página avisa antes de intentar subir algo que no cabe.

## Seguridad

- Las variables `VITE_*` quedan visibles en el navegador. La clave frena a quien no la
  conoce, pero no es una protección fuerte: usa la página solo con gente de confianza y
  no la publiques abierta a internet.
- Quien tenga la URL del script y la clave puede leer y escribir la hoja. Si se filtra,
  cambia `CLAVE_API` en Apps Script y en `.env`.
- No subas `.env` a GitHub (ya está en `.gitignore`).

## Pendiente respecto al proyecto anterior

Este proyecto guarda las métricas generales. No incluye todavía el desglose por región y
localidad ni las gráficas del histórico.
