import type { ResearchNote } from '../types/archlab';

export const RESEARCH_NOTES: ResearchNote[] = [
  {
    id: 'res_solar_algorithm',
    title: 'Astronomical Solar Geometry & Aperture Beam Projection',
    domain: 'Solar Radiation & Geometry',
    author: 'ARCH/LAB Simulation Methods',
    date: '2026-11',
    abstract:
      'Documents the solar declination, equation of time, and Sutherland–Hodgman polygon clipping routine used to project direct solar beams through architectural openings onto interior floor planes.',
    equations: [
      {
        label: 'Solar Zenith Cosine',
        formula: 'cos(z) = sin(φ)·sin(δ) + cos(φ)·cos(δ)·cos(ω)',
        variables: 'φ = latitude, δ = solar declination, ω = hour angle',
      },
      {
        label: 'Overhang Cutoff Drop',
        formula: 'Δh = (d_overhang + 0.5·t_wall) · tan(α) / cos(θ_inc)',
        variables: 'α = solar altitude, θ_inc = horizontal angle from wall normal',
      },
    ],
    assumptions: [
      'Uses Spencer (1971) Fourier series for solar declination and equation of time.',
      'Clear-sky direct normal irradiance modeled via Hottel / Bird air-mass transmittance.',
      'Standard 15° timezone meridian approximated from longitude.',
    ],
    limitations: [
      'Does not simulate external urban context shadows or terrain horizon obstruction.',
      'Diffuse sky radiation is not subdivided into Perez anisotropic sky patches.',
    ],
    linkedModule: 'solar',
  },
  {
    id: 'res_airflow_orifice',
    title: 'Simplified Bernoulli Orifice Network for Natural Ventilation',
    domain: 'Airflow & Passive Cooling',
    author: 'ARCH/LAB Environmental Physics',
    date: '2026-11',
    abstract:
      'Explains the explicit steady-state pressure coefficient (Cp) and sharp-edged orifice discharge formulation used for real-time cross-ventilation estimation, along with architectural hooks for future CFD solvers.',
    equations: [
      {
        label: 'Cross-Ventilation Flow Rate',
        formula: 'Q = C_d · A_eff · √(2·ΔP / ρ)',
        variables: 'C_d = 0.62, A_eff = 1/√(1/A_in² + 1/A_out²), ΔP = 0.5·ρ·v²·ΔCp',
      },
      {
        label: 'Air Changes per Hour',
        formula: 'ACH = (Q · 3600) / V_room',
        variables: 'V_room = L · W · H (m³)',
      },
    ],
    assumptions: [
      'Steady-state incompressible air at ρ = 1.204 kg/m³ (20°C).',
      'Empirical facade pressure coefficients (+0.7 windward, -0.35 leeward).',
      'Single-sided regime falls back to Warren & Parkins empirical correlation Q = 0.025·A·v.',
    ],
    limitations: [
      'Explicitly NOT a Navier–Stokes Computational Fluid Dynamics (CFD) solver.',
      'Does not resolve vortex shedding, interior furniture drag, or thermal stratification plumes.',
    ],
    linkedModule: 'wind',
  },
  {
    id: 'res_thermal_steady',
    title: '1D Multi-Layer Conduction & Envelope Thermal Balance',
    domain: 'Building Envelope Physics',
    author: 'ARCH/LAB Envelope Group',
    date: '2026-11',
    abstract:
      'Details the steady-state Fourier conduction network across multi-layer wall assemblies, interior/exterior boundary film resistances, and glazing solar heat gain weighting.',
    equations: [
      {
        label: 'Assembly U-Value',
        formula: 'U = 1 / (R_si + Σ(d_i / λ_i) + R_se)',
        variables: 'R_si = 0.13 m²K/W, R_se = 0.04 m²K/W, d_i = layer thickness (m), λ_i = conductivity',
      },
      {
        label: 'Net Steady-State Balance',
        formula: 'Q_net = Σ(U_k · A_k) · (T_ext - T_int) + Σ(A_w · SHGC · I_inc)',
        variables: 'Positive Q_net indicates heat gain into interior zone',
      },
    ],
    assumptions: [
      '1D steady-state heat flow normal to envelope surfaces per EN ISO 6946.',
      'Homogeneous material layers using handbook thermal conductivity values.',
    ],
    limitations: [
      'Excludes 2D/3D linear thermal bridges at slab edges and window frames.',
      'Does not run dynamic hourly RC thermal mass time-stepping inside the steady-state readout.',
    ],
    linkedModule: 'thermal',
  },
  {
    id: 'res_daylight_acoustics',
    title: 'Split-Flux Daylight Factor & Sabine Room Acoustics',
    domain: 'Daylight & Indoor Acoustics',
    author: 'ARCH/LAB Sensory Lab',
    date: '2026-11',
    abstract:
      'Combines BRE split-flux daylight illuminance grid estimation with diffuse-field Sabine/Eyring reverberation and 1st-order image-source wall reflections.',
    equations: [
      {
        label: 'Internally Reflected Component (IRC)',
        formula: 'IRC = (0.85 · Σ(A_w · VT) · C) / (A_total · (1 - R_mean))',
        variables: 'VT = visible transmittance, R_mean = area-weighted surface reflectance',
      },
      {
        label: 'Sabine Reverberation Time',
        formula: 'RT60 = 0.161 · V / Σ(S_i · α_i)',
        variables: 'V = room volume (m³), S_i = surface area (m²), α_i = octave absorption coeff',
      },
    ],
    assumptions: [
      'Workplane evaluated at 750 mm horizontal grid (12 × 9 sampling cells).',
      'Diffuse sound field assumed for Sabine/Eyring RT60; specular mirror-image method for 1st-order rays.',
    ],
    limitations: [
      'Daylight grid approximates inter-reflection via split-flux rather than backward ray-tracing (Radiance).',
      'Acoustic rays evaluate 1st-order wall bounces only without diffraction around interior partitions.',
    ],
    linkedModule: 'daylight',
  },
];
