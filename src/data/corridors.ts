/**
 * D' UNA — Corredores troncales por ciudad (datos compartidos).
 *
 * Extraído sin cambios de `TransitLeafletMapContainer.tsx` (Fase 4) para
 * que Leaflet y MapLibre dibujen exactamente los mismos corredores.
 * Formato: [lat, lon] (el orden que usa Leaflet; MapLibre lo invierte
 * al construir el GeoJSON). Son trazos aproximados de referencia, no
 * geometría oficial de cada operador.
 */

export interface CityCorridor {
  name: string;
  color: string;
  path: [number, number][];
}

export const CITY_CORRIDORS: Record<string, CityCorridor[]> = {
  bogota: [
    {
      name: 'Troncal Caracas',
      color: '#0B4FFF',
      path: [
        [4.52986, -74.121498], // Portal Usme
        [4.5757, -74.1208], // Calle 40 Sur (aquí se desvía la H27 a Portal Tunal)
        [4.5882, -74.0953], // Molinos
        [4.6151, -74.0752], // Tercer Milenio
        [4.6294, -74.0682], // Calle 45
        [4.6612, -74.0613], // Calle 72
        [4.6672, -74.0601], // Héroes
      ],
    },
    {
      name: 'Ramal a Portal Tunal',
      color: '#0A1E4A',
      path: [
        [4.5757, -74.1208], // Calle 40 Sur
        [4.5683, -74.1393], // Portal Tunal T2 (destino real de la H27)
      ],
    },
    {
      name: 'Troncal Autonorte',
      color: '#0B4FFF',
      path: [
        [4.6672, -74.0601], // Héroes
        [4.6853, -74.0572], // Calle 100
        [4.7121, -74.0532], // Calle 127
        [4.7332, -74.0491], // Toberín
        [4.7571, -74.0453], // Portal Norte
      ],
    },
    {
      name: 'Troncal Calle 26',
      color: '#0A1E4A',
      path: [
        [4.6062, -74.0712], // Centro Memoria
        [4.6284, -74.0883], // CAN
        [4.6462, -74.1031], // Salitre el Greco
        [4.6663, -74.1162], // Modelia
        [4.6854, -74.1352], // Portal Eldorado
      ],
    },
    {
      name: 'Troncal NQS',
      color: '#0B4FFF',
      path: [
        [4.5952, -74.1391], // Portal Sur
        [4.6153, -74.1052], // General Santander
        [4.6362, -74.0841], // Ricaurte
        [4.6621, -74.0753], // Campín
        [4.6881, -74.0622], // Castellana
      ],
    },
  ],
  medellin: [
    {
      name: 'Línea A Metro',
      color: '#0B4FFF',
      path: [
        [6.3352, -75.5481], // Niquía
        [6.2982, -75.5563], // Acevedo
        [6.2514, -75.5682], // San Antonio
        [6.2081, -75.5864], // Poblado
        [6.1751, -75.6023], // La Estrella
      ],
    },
    {
      name: 'Línea 1 Metroplús',
      color: '#0A1E4A',
      path: [
        [6.2312, -75.6012], // U de Medellín
        [6.2412, -75.5812], // Rosales
        [6.2514, -75.5682], // San Antonio
        [6.2782, -75.5582], // Aranjuez
      ],
    },
  ],
  cali: [
    {
      name: 'Troncal MÍO T31',
      color: '#0B4FFF',
      path: [
        [3.4784, -76.5052], // Paso del Comercio
        [3.4521, -76.5284], // San Pedro
        [3.4352, -76.5321], // Tequendama
        [3.4121, -76.5383], // Capri
        [3.3752, -76.5451], // Universidades
      ],
    },
  ],
  barranquilla: [
    {
      name: 'Troncal Transmetro R1',
      color: '#0B4FFF',
      path: [
        [10.9251, -74.7782], // Portal Soledad
        [10.9582, -74.7912], // La 21
        [10.9982, -74.8051], // Romelio Martínez
      ],
    },
  ],
  bucaramanga: [
    {
      name: 'Troncal Metrolínea T3',
      color: '#0B4FFF',
      path: [
        [6.9921, -73.0514], // Portal Piedecuesta
        [7.0682, -73.0952], // Cañaveral
        [7.1284, -73.1251], // Quebradaseca
      ],
    },
  ],
};

/** Centro por defecto de cada ciudad, [lat, lon]. */
export const CITY_DEFAULT_COORDS: Record<string, [number, number]> = {
  bogota: [4.66, -74.075],
  medellin: [6.251, -75.568],
  cali: [3.435, -76.532],
  barranquilla: [10.987, -74.788],
  bucaramanga: [7.119, -73.122],
  cartagena: [10.406, -75.514],
  pereira: [4.813, -75.694],
};
