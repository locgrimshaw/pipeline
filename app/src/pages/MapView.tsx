import maplibregl from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import { useEffect, useRef, useState } from 'react'
import { SECTORS, sectorLabel } from '../lib/format'
import { supabase } from '../lib/supabase'

interface Row {
  id: string; uas_reference: string; lpa: string; description: string | null
  decision: string | null; flagged_sector: string[]; geometry: GeoJSON.Geometry
}

// MapLibre view of planning applications (spec §8). Raster OSM tiles keep it
// dependency-free; swap for the practice's preferred basemap style if wanted.
export default function MapView() {
  const container = useRef<HTMLDivElement>(null)
  const map = useRef<maplibregl.Map | null>(null)
  const [sector, setSector] = useState('')
  const [count, setCount] = useState<number | null>(null)

  useEffect(() => {
    if (!container.current) return
    map.current = new maplibregl.Map({
      container: container.current,
      style: {
        version: 8,
        sources: {
          osm: {
            type: 'raster',
            tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
            tileSize: 256,
            attribution: '© OpenStreetMap contributors',
          },
        },
        layers: [{ id: 'osm', type: 'raster', source: 'osm' }],
      },
      center: [-2.5, 54.5],
      zoom: 5,
    })
    return () => map.current?.remove()
  }, [])

  useEffect(() => {
    let live = true
    let query = supabase.from('v_planning_geojson')
      .select('id, uas_reference, lpa, description, decision, flagged_sector, geometry')
      .limit(2000)
    if (sector) query = query.contains('flagged_sector', [sector])
    query.then(({ data }) => {
      if (!live || !map.current) return
      const rows = (data ?? []) as Row[]
      setCount(rows.length)
      const geojson: GeoJSON.FeatureCollection = {
        type: 'FeatureCollection',
        features: rows.map((r) => ({
          type: 'Feature',
          geometry: r.geometry,
          properties: {
            label: `${r.uas_reference} — ${r.description ?? ''}`.slice(0, 160),
          },
        })),
      }
      const apply = () => {
        const existing = map.current!.getSource('planning') as maplibregl.GeoJSONSource | undefined
        if (existing) existing.setData(geojson)
        else {
          map.current!.addSource('planning', { type: 'geojson', data: geojson })
          map.current!.addLayer({
            id: 'planning-points',
            type: 'circle',
            source: 'planning',
            paint: {
              'circle-radius': 5,
              'circle-color': '#1f3a5f',
              'circle-opacity': 0.7,
              'circle-stroke-width': 1,
              'circle-stroke-color': '#ffffff',
            },
          })
          map.current!.on('click', 'planning-points', (e) => {
            const f = e.features?.[0]
            if (!f) return
            new maplibregl.Popup()
              .setLngLat(e.lngLat)
              .setText(String(f.properties?.label ?? ''))
              .addTo(map.current!)
          })
        }
      }
      if (map.current.isStyleLoaded()) apply()
      else map.current.once('load', apply)
    })
    return () => {
      live = false
    }
  }, [sector])

  return (
    <>
      <h1>Map — planning applications</h1>
      <div className="filters">
        <select value={sector} onChange={(e) => setSector(e.target.value)}>
          <option value="">All sectors</option>
          {SECTORS.map((s) => <option key={s} value={s}>{sectorLabel(s)}</option>)}
        </select>
        {count != null && <span className="muted" style={{ alignSelf: 'center' }}>{count} applications shown</span>}
      </div>
      <div className="map-wrap" ref={container} />
    </>
  )
}
