export type District = { name: string; city: string; latitude: number; longitude: number };

/**
 * Tricity districts with an approximate central point. Centres are hand-placed near each
 * district's middle (not computed from boundary polygons); refine them against OSM admin
 * boundaries when precision matters.
 */
export const TRICITY_DISTRICTS: readonly District[] = [
  ...(
    [
      ['Śródmieście', 54.352, 18.653],
      ['Wrzeszcz Dolny', 54.376, 18.6],
      ['Wrzeszcz Górny', 54.38, 18.612],
      ['Oliwa', 54.41, 18.57],
      ['Żabianka-Wejhera-Jelitkowo-Tysiąclecia', 54.423, 18.583],
      ['Przymorze Małe', 54.4075, 18.603],
      ['Przymorze Wielkie', 54.4115, 18.5985],
      ['Zaspa-Młyniec', 54.395, 18.598],
      ['Zaspa-Rozstaje', 54.388, 18.606],
      ['Brzeźno', 54.405, 18.64],
      ['Letnica', 54.389, 18.652],
      ['Nowy Port', 54.397, 18.673],
      ['Stogi', 54.37, 18.72],
      ['Przeróbka', 54.3665, 18.685],
      ['Wyspa Sobieszewska', 54.327, 18.84],
      ['Orunia-Św. Wojciech-Lipce', 54.325, 18.62],
      ['Orunia Górna-Gdańsk Południe', 54.31, 18.585],
      ['Chełm', 54.334, 18.578],
      ['Ujeścisko-Łostowice', 54.325, 18.56],
      ['Siedlce', 54.3425, 18.615],
      ['Wzgórze Mickiewicza', 54.3678, 18.6163],
      ['Suchanino', 54.3715, 18.5985],
      ['Aniołki', 54.3665, 18.629],
      ['Młyniska', 54.373, 18.632],
      ['Rudniki', 54.359, 18.642],
      ['Olszynka', 54.3365, 18.7],
      ['Piecki-Migowo', 54.383, 18.57],
      ['Matarnia', 54.3866, 18.4936],
      ['Kokoszki', 54.39, 18.47],
      ['Osowa', 54.42, 18.48],
      ['Jasień', 54.328, 18.525],
      ['Brętowo', 54.3935, 18.575],
      ['VII Dwór', 54.383, 18.6205],
      ['Strzyża', 54.377, 18.605],
      ['Krakowiec-Górki Zachodnie', 54.32, 18.66],
    ] as const
  ).map(([name, latitude, longitude]) => ({ name, city: 'Gdańsk', latitude, longitude })),
  ...(
    [
      ['Śródmieście', 54.519, 18.54],
      ['Kamienna Góra', 54.52, 18.53],
      ['Grabówek', 54.513, 18.545],
      ['Oksywie', 54.556, 18.53],
      ['Obłuże', 54.553, 18.551],
      ['Pogórze', 54.548, 18.533],
      ['Babie Doły', 54.563, 18.54],
      ['Chylonia', 54.5445, 18.466],
      ['Cisowa', 54.543, 18.43],
      ['Dąbrowa', 54.566, 18.488],
      ['Karwiny', 54.52, 18.483],
      ['Leszczynki', 54.504, 18.493],
      ['Mały Kack', 54.478, 18.537],
      ['Wielki Kack', 54.469, 18.495],
      ['Orłowo', 54.477, 18.556],
      ['Redłowo', 54.488, 18.536],
      ['Działki Leśne', 54.499, 18.518],
      ['Witomino-Leśniczówka', 54.509, 18.51],
      ['Witomino-Radiostacja', 54.508, 18.493],
      ['Wiczlino', 54.517, 18.42],
      ['Pustki Cisowskie-Demptowo', 54.526, 18.435],
      ['Wzgórze Świętego Maksymiliana', 54.509, 18.538],
    ] as const
  ).map(([name, latitude, longitude]) => ({ name, city: 'Gdynia', latitude, longitude })),
  { name: 'Sopot Dolny', city: 'Sopot', latitude: 54.443, longitude: 18.566 },
  { name: 'Sopot Górny', city: 'Sopot', latitude: 54.435, longitude: 18.55 },
];
