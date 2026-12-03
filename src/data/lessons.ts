import type { LessonEntry } from '../types/archlab';

export const LEARNING_LESSONS: LessonEntry[] = [
  {
    id: 'lesson_window_orientation',
    title: 'How does window orientation affect sunlight penetration?',
    category: 'Solar Architecture',
    durationLabel: '12 min interactive lab',
    difficulty: 'Foundational',
    objective:
      'Measure how rotating a single-window room from South (0°) to East (-90°) and West (+90°) shifts peak solar altitude, penetration depth, and shading effectiveness.',
    overview:
      'Window orientation is the primary geometric lever controlling when and how deeply direct solar beams enter a room. In this experiment, you will rotate ROOM 01 while holding window dimensions constant, observing real-time changes in interior floor sun patches.',
    module: 'solar',
    steps: [
      {
        id: 'step_1',
        title: '1. Baseline True-South Orientation (0°)',
        instruction: 'Apply the true-South baseline at summer noon (12:00, June 21).',
        explanation:
          'Facing South at mid-day, solar altitude reaches ~65°. Notice how the 600 mm exterior overhang intercepts most of the high-angle summer beam, keeping floor penetration shallow.',
        applyPreset: { orientationDeg: 0, month: 6, hourDecimal: 12.0, overhangDepthMm: 600 },
      },
      {
        id: 'step_2',
        title: '2. Rotate 90° to Face West (+90°)',
        instruction: 'Rotate the room +90° so the aperture faces West, then inspect afternoon (16:00).',
        explanation:
          'At 16:00 in the afternoon, the sun sits much lower in the western sky (~35°). Horizontal overhangs become far less effective against low-angle western rays, causing deep floor penetration and high afternoon solar heat gain.',
        applyPreset: { orientationDeg: 90, month: 6, hourDecimal: 16.0, overhangDepthMm: 600 },
      },
      {
        id: 'step_3',
        title: '3. Compare Winter Solstice South Exposure',
        instruction: 'Return orientation to 0° (South) and switch the date to December 21 at noon.',
        explanation:
          'In winter, the noon sun drops to ~19° altitude. Rays slip cleanly underneath the 600 mm overhang and reach deep across the room floor, delivering beneficial passive heating.',
        applyPreset: { orientationDeg: 0, month: 12, hourDecimal: 12.0, overhangDepthMm: 600 },
      },
    ],
    caseStudy: {
      building: 'Jacobs House II (Solar Hemicycle)',
      location: 'Middleton, Wisconsin, USA',
      architect: 'Frank Lloyd Wright (1948)',
      insight:
        'A curved south-facing glass wall paired with deep roof eaves blocks high summer sun while admitting low winter beams onto a stone thermal-mass floor.',
    },
  },
  {
    id: 'lesson_cross_ventilation',
    title: 'Cross Ventilation vs. Single-Sided Airflow',
    category: 'Natural Ventilation',
    durationLabel: '10 min interactive lab',
    difficulty: 'Foundational',
    objective:
      'Compare Air Changes per Hour (ACH) and indoor pressure differentials when air enters and exits opposite facades versus a single wall.',
    overview:
      'An open window alone rarely produces strong airflow unless air has a lower-pressure exit path. Manipulate wind angle and opening percentages to observe how pressure zones drive air exchange.',
    module: 'wind',
    steps: [
      {
        id: 'step_1',
        title: '1. Active Cross-Ventilation Path',
        instruction: 'Set SSW wind (205°) with South window 80% open and North door 80% open.',
        explanation:
          'Positive windward pressure (+Cp) on the South facade and negative leeward suction (-Cp) on the North facade establish a continuous pressure gradient across the room.',
        applyPreset: { windDirectionDeg: 205, windowOpenPct: 80, orientationDeg: 0 },
      },
      {
        id: 'step_2',
        title: '2. Close Opposite Outlet (Single-Sided Regime)',
        instruction: 'Observe what happens when the leeward opening is sealed or wind blows parallel.',
        explanation:
          'With parallel wind (90°/270°) or only one active aperture, pressure difference collapses to small turbulent eddies, reducing air exchange rate by more than 70%.',
        applyPreset: { windDirectionDeg: 90, windowOpenPct: 80, orientationDeg: 0 },
      },
    ],
    caseStudy: {
      building: 'Gando Primary School',
      location: 'Gando, Burkina Faso',
      architect: 'Diébédo Francis Kéré (2001)',
      insight:
        'Perforated brick walls and an elevated double-skin roof harness both wind-driven cross ventilation and thermal stack exhaust in a hot arid climate.',
    },
  },
  {
    id: 'lesson_thermal_envelope',
    title: 'Envelope Insulation & Glazing Heat Balance',
    category: 'Thermal Performance',
    durationLabel: '10 min interactive lab',
    difficulty: 'Intermediate',
    objective:
      'Evaluate how changing wall core material, cavity insulation thickness, and glazing specification alters U-value and conductive heat loss.',
    overview:
      'Building envelopes lose heat fastest through uninsulated thermal bridges and single glazing. Test sequential upgrades to the envelope assembly.',
    module: 'thermal',
    steps: [
      {
        id: 'step_1',
        title: '1. Uninsulated Masonry Baseline',
        instruction: 'Inspect a solid brick wall with 0 mm insulation.',
        explanation:
          'Fired clay brick alone has a relatively high U-value (~1.8 W/m²K), allowing rapid conductive heat loss during winter.',
        applyPreset: { wallMaterialId: 'mat_brick_clay', insulationThicknessMm: 0 },
      },
      {
        id: 'step_2',
        title: '2. Add 160 mm Mineral Wool Cavity Insulation',
        instruction: 'Increase continuous insulation to 160 mm.',
        explanation:
          'Because mineral wool has thermal conductivity λ = 0.036 W/(m·K), adding 160 mm lowers the opaque wall U-value below 0.22 W/m²K and raises interior wall surface temperature near room air temperature.',
        applyPreset: { wallMaterialId: 'mat_brick_clay', insulationThicknessMm: 160 },
      },
    ],
    caseStudy: {
      building: '2226 Office Building',
      location: 'Lustenau, Austria',
      architect: 'Baumschlager Eberle (2013)',
      insight:
        'Thick insulated brick masonry combined with high thermal mass and automated vent flaps maintains stable 22–26°C indoor comfort with zero mechanical heating or cooling.',
    },
  },
  {
    id: 'lesson_daylight_acoustics',
    title: 'Balancing Daylight Distribution & Acoustic Clarity',
    category: 'Daylight & Acoustics',
    durationLabel: '12 min interactive lab',
    difficulty: 'Intermediate',
    objective:
      'Examine the trade-off between hard reflective finishes (high daylight bounce, long RT60) and porous acoustic finishes.',
    overview:
      'High-reflectance plaster boosts interior daylight uniformity, yet creates excessive reverberation. Explore how perforated acoustic ceiling baffles improve RT60 while preserving daylight.',
    module: 'acoustics',
    steps: [
      {
        id: 'step_1',
        title: '1. Hard Reflective Surfaces',
        instruction: 'Evaluate baseline lime plaster ceiling + concrete/brick walls.',
        explanation:
          'Smooth plaster achieves 78% light reflectance but only ~0.03 acoustic absorption, yielding an RT60 near 0.9 seconds in an 81 m³ studio.',
        applyPreset: { ceilingMaterialId: 'mat_plaster_lime', windowWidthMm: 3200 },
      },
      {
        id: 'step_2',
        title: '2. Perforated Acoustic Ceiling Baffle',
        instruction: 'Apply perforated acoustic ceiling panels (NRC 0.75, reflectance 0.72).',
        explanation:
          'Reverberation time drops below 0.45 seconds for crisp speech intelligibility while retaining 72% diffuse light reflectance.',
        applyPreset: { ceilingMaterialId: 'mat_acoustic_felt_baffle', windowWidthMm: 3200 },
      },
    ],
    caseStudy: {
      building: 'Crown Hall (Acoustic & Daylight Study)',
      location: 'Chicago, Illinois, USA',
      architect: 'Mies van der Rohe (1956)',
      insight:
        'Large clear-span glazed volumes require calibrated acoustic ceiling absorption and lower translucent glazing bands to control both glare and reverberation.',
    },
  },
];
