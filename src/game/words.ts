import type { LanguageCode } from './types';

export interface WordBank {
  short: string[]; // 3-5 letters
  medium: string[]; // 6-7 letters
  long: string[]; // 8-10 letters
  elite: string[]; // 10-13 letters
}

// ASCII-normalized lowercase words so physical and native mobile keyboards work universally.
const ENGLISH: WordBank = {
  short: [
    'arc', 'ash', 'bay', 'beam', 'bolt', 'burn', 'cell', 'core', 'craft', 'dart',
    'dash', 'dawn', 'deck', 'dock', 'drift', 'drone', 'dust', 'echo', 'edge', 'emit',
    'flare', 'fleet', 'flux', 'forge', 'frost', 'fuel', 'gate', 'glow', 'grid', 'gyro',
    'halo', 'hawk', 'heat', 'helm', 'hull', 'ion', 'iron', 'jet', 'keel', 'laser',
    'launch', 'lift', 'link', 'lock', 'loop', 'lunar', 'mars', 'mass', 'mesh', 'mint',
    'mist', 'moon', 'nebula', 'node', 'nova', 'null', 'orbit', 'oxide', 'pack', 'path',
    'peak', 'phase', 'pilot', 'ping', 'plume', 'pod', 'port', 'pulse', 'rail', 'ram',
    'rank', 'ray', 'relay', 'rift', 'ring', 'rise', 'rock', 'rover', 'scan', 'shard',
    'shell', 'shift', 'ship', 'shot', 'signal', 'sky', 'solar', 'spark', 'spin', 'star',
    'steam', 'steel', 'storm', 'surge', 'swift', 'sync', 'tank', 'thrust', 'tide', 'titan',
    'torch', 'track', 'trail', 'turn', 'unit', 'vault', 'vector', 'vent', 'void', 'volt',
    'warp', 'wave', 'wind', 'wing', 'wire', 'zero', 'zone', 'zoom', 'apex', 'axis',
    'base', 'blast', 'blink', 'boost', 'brake', 'brave', 'breeze', 'cable', 'cargo', 'chart',
    'chord', 'clamp', 'clear', 'cliff', 'cloud', 'comet', 'crisp', 'crown', 'curve', 'delta'
  ],
  medium: [
    'aegis', 'anchor', 'apollo', 'armor', 'array', 'ascent', 'aster', 'aurora', 'beacon',
    'binary', 'blaster', 'breach', 'bridge', 'bunker', 'burner', 'canopy', 'canyon', 'carbon',
    'carrier', 'caster', 'chrono', 'cipher', 'citadel', 'cluster', 'cobalt', 'colony', 'combat',
    'comets', 'compass', 'conduit', 'corona', 'cosmos', 'crater', 'cruiser', 'crystal', 'cyborg',
    'dagger', 'defend', 'deflect', 'deploy', 'dynamo', 'eclipse', 'emitter', 'empire', 'energy',
    'engine', 'escort', 'fission', 'flight', 'frigate', 'fusion', 'galaxy', 'gamma', 'garnet',
    'geyser', 'glacier', 'gravity', 'gunner', 'hangar', 'harbor', 'hazard', 'helios', 'helium',
    'horizon', 'hunter', 'ignite', 'impact', 'impulse', 'indigo', 'inject', 'ionize', 'jolt',
    'kepler', 'kinetic', 'knight', 'lancer', 'launch', 'legacy', 'lifted', 'magnet', 'mantle',
    'matrix', 'meteor', 'mirror', 'missile', 'module', 'motion', 'nebula', 'neutron', 'nexus',
    'nomad', 'nozzle', 'nuclear', 'octane', 'omega', 'optic', 'orbital', 'origin', 'oxygen',
    'parsec', 'patrol', 'payload', 'photon', 'planet', 'plasma', 'portal', 'prism', 'probe',
    'proton', 'pulsar', 'pylon', 'quasar', 'quartz', 'radial', 'radius', 'ranger', 'reactor',
    'recon', 'reflex', 'repair', 'rocket', 'rotor', 'rover', 'runway', 'saturn', 'scanner',
    'sector', 'seeker', 'sensor', 'sentry', 'shadow', 'shield', 'shroud', 'shuttle', 'signal',
    'sniper', 'socket', 'solstice', 'sonic', 'sphere', 'spiral', 'sprint', 'squad', 'static',
    'stealth', 'strata', 'striker', 'strive', 'summit', 'switch', 'system', 'tactic', 'target',
    'tempest', 'tether', 'thruster', 'timber', 'torque', 'tracer', 'transit', 'trench', 'trident',
    'tunnel', 'turbine', 'turret', 'twilight', 'uplink', 'vacuum', 'valkyrie', 'vanguard', 'vapor',
    'vector', 'veloce', 'vessel', 'vertex', 'victor', 'vortex', 'voyage', 'warden', 'zenith'
  ],
  long: [
    'accelerator', 'afterburner', 'airlock', 'alignment', 'altitude', 'amplifier', 'anomaly',
    'asteroid', 'atmosphere', 'autopilot', 'barricade', 'battalion', 'blackhole', 'broadside',
    'calibration', 'capacitor', 'catapult', 'centurion', 'chronicle', 'collision', 'commander',
    'composite', 'condenser', 'conquest', 'constellation', 'container', 'coordinate', 'corridor',
    'countdown', 'crosshair', 'cryogenic', 'cyclotron', 'defender', 'deflector', 'destroyer',
    'detection', 'dimension', 'discharge', 'distortion', 'dominion', 'downlink', 'dreadnought',
    'electromagnetic', 'elevation', 'emergency', 'endurance', 'envelope', 'equilibrium', 'evasion',
    'exhaustion', 'expedition', 'explosion', 'extruder', 'firewall', 'flamethrower', 'flywheel',
    'frequency', 'frontier', 'generator', 'geodesic', 'gravitation', 'gyroscope', 'hardpoint',
    'headwind', 'heliosphere', 'hologram', 'horizon', 'hyperdrive', 'hyperion', 'ignition',
    'incinerate', 'induction', 'infinity', 'interceptor', 'interface', 'ionosphere', 'isolation',
    'jettison', 'keyboard', 'kilometer', 'kinetic', 'launcher', 'lightspeed', 'lockdown',
    'longitude', 'magnetic', 'magnitude', 'mainframe', 'maneuver', 'meridian', 'metadata',
    'meteorite', 'microwave', 'millimeter', 'momentum', 'monolith', 'navigation', 'neutron',
    'novaflare', 'observatory', 'obsidian', 'odyssey', 'operator', 'outpost', 'overcharge',
    'overdrive', 'overload', 'override', 'parallax', 'perimeter', 'periscope', 'photonic',
    'planetary', 'polarity', 'position', 'precision', 'pressure', 'processor', 'projectile',
    'propellant', 'propulsion', 'protector', 'protocol', 'quadrant', 'radiation', 'radiator',
    'rangefinder', 'redshift', 'reflector', 'regulator', 'reinforce', 'resonance', 'reticle',
    'satellite', 'scattering', 'schematic', 'scrambler', 'sentinel', 'sequence', 'shockwave',
    'silencer', 'simulator', 'singularity', 'solenoid', 'spaceship', 'spectrum', 'stabilize',
    'starlight', 'starship', 'stealthy', 'stratosphere', 'suborbital', 'supernova', 'suppressor',
    'telemetry', 'telescope', 'terminal', 'terrestrial', 'thrusters', 'titanium', 'torpedo',
    'trajectory', 'transducer', 'transfer', 'transmit', 'transport', 'turbulence', 'ultraviolet',
    'unstoppable', 'vanguard', 'velocity', 'vibration', 'vigilant', 'warhead', 'waveform'
  ],
  elite: [
    'acceleration', 'antimatter', 'astrophysics', 'battleship', 'bifurcation', 'calibration',
    'centrifugal', 'communication', 'configuration', 'consolidation', 'constellation', 'containment',
    'countermeasure', 'cybernetic', 'deceleration', 'destabilize', 'determination', 'displacement',
    'electromagnet', 'exosphere', 'extrapolation', 'gravitational', 'intergalactic', 'interplanetary',
    'interstellar', 'magnetosphere', 'microprocessor', 'multiverse', 'nanotechnology', 'navigation',
    'neutralization', 'observatory', 'optimization', 'oscillation', 'overclocking', 'penetration',
    'perpendicular', 'photosphere', 'reconnaissance', 'synchronization', 'telecommunication',
    'teleportation', 'thermodynamic', 'transmission', 'triangulation', 'ultralight', 'visualization'
  ]
};

const SPANISH: WordBank = {
  short: [
    'aero', 'alba', 'arco', 'astro', 'base', 'brisa', 'campo', 'carga', 'caza', 'cielo',
    'clave', 'cobre', 'cometa', 'coral', 'costa', 'delta', 'dron', 'eco', 'eje', 'flota',
    'foco', 'fuego', 'fuga', 'gama', 'giro', 'gravedad', 'haze', 'hielo', 'hierro', 'ion',
    'laser', 'linea', 'lote', 'luna', 'luz', 'marte', 'masa', 'metal', 'mira', 'moto',
    'nube', 'nave', 'nodo', 'norte', 'nova', 'onda', 'oro', 'oxido', 'panel', 'paso',
    'pico', 'pista', 'plano', 'plomo', 'polvo', 'portal', 'pulso', 'punto', 'radar', 'radio',
    'rayo', 'red', 'ruta', 'salto', 'senal', 'solar', 'sonda', 'sur', 'tactica', 'tierra',
    'torre', 'traza', 'turno', 'vapor', 'vela', 'vento', 'vida', 'vista', 'vuelo', 'zona'
  ],
  medium: [
    'alarma', 'alcance', 'ancla', 'antena', 'armada', 'aurora', 'avance', 'bateria', 'blindaje',
    'bloque', 'bronce', 'camara', 'canion', 'capitan', 'carbon', 'carguero', 'casco', 'centro',
    'ciclon', 'cifrado', 'codigo', 'cohete', 'colonia', 'combate', 'comando', 'compas', 'corona',
    'crater', 'cristal', 'crucero', 'cubierta', 'defensa', 'deriva', 'destino', 'dinamo', 'disparo',
    'eclipse', 'emisor', 'energia', 'enlace', 'escudo', 'espacio', 'espectro', 'estrella', 'faro',
    'fisura', 'foton', 'fragata', 'fuerza', 'fusion', 'galaxia', 'gemini', 'helice', 'impacto',
    'impulso', 'jetpack', 'lanza', 'lanzar', 'magneto', 'matriz', 'meteoro', 'mision', 'modulo',
    'motor', 'nebula', 'nucleo', 'orbita', 'origen', 'oxigeno', 'parsec', 'patrulla', 'planeta',
    'plasma', 'prisma', 'reactor', 'reflejo', 'rescate', 'retorno', 'robot', 'saturno', 'sector'
  ],
  long: [
    'acelerador', 'aeroespacial', 'alineacion', 'altitud', 'amplitud', 'asteroide', 'atmosfera',
    'blindado', 'calibracion', 'capacitor', 'catapulta', 'centurion', 'colision', 'comandante',
    'combustible', 'comunicacion', 'conexion', 'constelacion', 'coordenada', 'corredor', 'criogenico',
    'deflector', 'destructor', 'deteccion', 'dimension', 'descarga', 'distorsion', 'elevacion',
    'emergencia', 'encendido', 'estacion', 'estrategia', 'evasion', 'expedicion', 'explosion',
    'frecuencia', 'frontera', 'generador', 'giroscopio', 'hiperespacio', 'horizonte', 'impactador',
    'inductor', 'infinito', 'interceptor', 'interfaz', 'kilometro', 'lanzadera', 'magnetico',
    'maniobra', 'meridiano', 'meteorito', 'navegacion', 'observatorio', 'operador', 'perimetro'
  ],
  elite: [
    'aceleracion', 'antimateria', 'astrofisica', 'comunicacion', 'configuracion', 'constelacion',
    'contramedida', 'desaceleracion', 'electromagneto', 'estabilizador', 'hiperimpulso',
    'intergalactico', 'interplanetario', 'interestelar', 'magnetosfera', 'microprocesador',
    'nanotecnologia', 'neutralizacion', 'optimizacion', 'reconocimiento', 'sincronizacion',
    'supernova', 'telemetria', 'termodinamica', 'transmision', 'triangulacion'
  ]
};

const FRENCH: WordBank = {
  short: [
    'acier', 'aile', 'aire', 'alpin', 'angle', 'apex', 'astre', 'atome', 'axe', 'base',
    'bleu', 'bloc', 'brume', 'cable', 'cap', 'char', 'ciel', 'cle', 'code', 'coeur',
    'comet', 'cone', 'corde', 'corps', 'cours', 'cyber', 'dame', 'delta', 'droit', 'drone',
    'echo', 'eclat', 'effet', 'elan', 'epave', 'essai', 'etoile', 'faille', 'fer', 'feu',
    'fil', 'flare', 'flux', 'force', 'fosse', 'front', 'fuite', 'fusee', 'garde', 'gaz',
    'glace', 'guide', 'halos', 'haute', 'ion', 'jet', 'laser', 'liane', 'lien', 'ligne',
    'lueur', 'lune', 'mars', 'masse', 'metal', 'mille', 'mine', 'mode', 'mont', 'mur',
    'nappe', 'neige', 'nord', 'nova', 'nuit', 'onde', 'orbite', 'ouest', 'pack', 'palier',
    'passe', 'phare', 'phase', 'pilot', 'piste', 'plan', 'plume', 'poids', 'point', 'pont',
    'porte', 'poste', 'pouls', 'prism', 'quai', 'radar', 'radio', 'rail', 'rang', 'rayon',
    'rive', 'roche', 'route', 'sable', 'saut', 'scene', 'sens', 'silo', 'socle', 'solar',
    'sonde', 'sort', 'star', 'sud', 'table', 'temps', 'terre', 'tete', 'tir', 'toile',
    'tour', 'trace', 'train', 'tube', 'unite', 'vent', 'verre', 'vide', 'vitesse', 'voile',
    'voie', 'vol', 'volt', 'voute', 'zero', 'zone'
  ],
  medium: [
    'alarme', 'alliage', 'amorce', 'analyse', 'ancre', 'antenne', 'apollo', 'archive', 'armure',
    'assaut', 'atelier', 'aurore', 'balise', 'barrage', 'bassin', 'blindage', 'bouclier', 'bunker',
    'camera', 'canon', 'capsule', 'capteur', 'carbone', 'carling', 'caserne', 'cellule', 'central',
    'champ', 'chasse', 'chevron', 'chroma', 'chrono', 'cible', 'circuit', 'citadel', 'clarte',
    'cobalt', 'coffre', 'colonie', 'combat', 'comete', 'command', 'compas', 'conduit', 'control',
    'corail', 'cosmos', 'cratere', 'cristal', 'croiseur', 'defense', 'depart', 'derive', 'dessin',
    'detente', 'devier', 'diode', 'disque', 'dockers', 'domaine', 'dynamo', 'eclipse', 'ecran',
    'empire', 'energie', 'engine', 'entree', 'equipe', 'escale', 'escorte', 'espace', 'essieu',
    'etoiles', 'faisceau', 'falaise', 'foudre', 'fregate', 'fusion', 'galaxie', 'gamme', 'garnet',
    'glacier', 'gravite', 'griffe', 'groupe', 'hangar', 'horizon', 'impact', 'impuls', 'indice',
    'invite', 'jardin', 'lampe', 'lanceur', 'lumiere', 'machine', 'magneto', 'marine', 'matrice',
    'mesure', 'meteore', 'miroir', 'missile', 'mission', 'mobile', 'module', 'moteur', 'nebula',
    'neutron', 'niveau', 'nombre', 'noyau', 'numero', 'optique', 'orbite', 'origine', 'oxygene',
    'palier', 'parsec', 'patrou', 'photon', 'pilote', 'planete', 'plasma', 'portail', 'portee',
    'poutre', 'pression', 'prisme', 'projet', 'proton', 'pulsar', 'quasar', 'quartz', 'radial',
    'rampe', 'rapide', 'reacteur', 'rebond', 'recul', 'reflet', 'reglage', 'relais', 'relief',
    'remise', 'renfort', 'repere', 'reseau', 'retour', 'rivage', 'rocher', 'roquette', 'rotor',
    'satellite', 'scanner', 'secteur', 'sensed', 'signal', 'sommet', 'sonore', 'souffle', 'source',
    'spatial', 'sphere', 'spirale', 'station', 'support', 'surface', 'systeme', 'tactique', 'tempete',
    'tension', 'terrain', 'tirage', 'tourelle', 'trajet', 'transit', 'trempe', 'trench', 'tunnel',
    'turbine', 'vague', 'vapeur', 'vecteur', 'verrou', 'version', 'vigueur', 'visage', 'vortex'
  ],
  long: [
    'accelerateur', 'aerospatial', 'alignement', 'altitude', 'amplifieur', 'anomalie', 'asteroide',
    'atmosphere', 'autopilote', 'barricade', 'bataillon', 'calibration', 'capitaine', 'catapulte',
    'centurion', 'collision', 'commandant', 'combustible', 'connexion', 'constellation', 'container',
    'coordonnee', 'corridor', 'couverture', 'cryogenique', 'defenseur', 'deflecteur', 'destroyer',
    'detection', 'dimension', 'decharge', 'distorsion', 'dominion', 'elevation', 'emergences',
    'endurance', 'equilibre', 'escadrille', 'evasion', 'expedition', 'explosion', 'frequence',
    'frontiere', 'generateur', 'geodesique', 'gyroscope', 'hologramme', 'hyperespace', 'ignition',
    'induction', 'infini', 'intercept', 'interface', 'kilometre', 'lancement', 'longitude',
    'magnetique', 'magnitude', 'manoeuvre', 'meridien', 'meteorite', 'navigation', 'observatoire'
  ],
  elite: [
    'acceleration', 'antimatiere', 'astrophysique', 'communication', 'configuration', 'constellation',
    'contremesure', 'cybernetique', 'deceleration', 'destabiliser', 'electromagnet', 'exosphere',
    'gravitationnel', 'intergalactique', 'interplanetaire', 'interstellaire', 'magnetosphere',
    'microprocesseur', 'nanotechnologie', 'neutralisation', 'optimisation', 'oscillation',
    'reconnaissance', 'synchronisation', 'telemetrie', 'thermodynamique', 'transmission', 'triangulation'
  ]
};

const GERMAN: WordBank = {
  short: [
    'acht', 'ader', 'anker', 'apex', 'bahn', 'band', 'berg', 'blitz', 'block', 'boden',
    'boot', 'bord', 'brand', 'breit', 'bunker', 'code', 'deck', 'delta', 'dicht', 'dorf',
    'draht', 'drohne', 'druck', 'echo', 'eisen', 'erde', 'fahrt', 'feld', 'fels', 'feuer',
    'flamme', 'flug', 'flut', 'focus', 'form', 'front', 'funk', 'gamma', 'gas', 'geist',
    'glanz', 'glas', 'glut', 'grad', 'grat', 'grund', 'hafen', 'hagel', 'halle', 'halt',
    'heck', 'hell', 'helm', 'herd', 'himmel', 'hitze', 'hohe', 'holz', 'horn', 'ion',
    'jagd', 'kabel', 'kalt', 'kamm', 'kampf', 'kante', 'kapsel', 'kern', 'kette', 'kiel',
    'klar', 'knoten', 'komet', 'kopf', 'kraft', 'kreis', 'kreuz', 'krone', 'kugel', 'kurs',
    'ladung', 'lage', 'land', 'laser', 'lauf', 'leuchte', 'licht', 'linie', 'luft', 'magnet',
    'mars', 'masse', 'mast', 'meer', 'metall', 'mine', 'mond', 'motor', 'nebel', 'netz',
    'nord', 'nova', 'null', 'orbit', 'oxid', 'panel', 'pfad', 'phase', 'pilot', 'plan',
    'pol', 'port', 'puls', 'punkt', 'quarz', 'radar', 'radio', 'rand', 'raum', 'reif',
    'ring', 'rohr', 'rotor', 'route', 'rumpf', 'satz', 'schiff', 'schild', 'schott', 'schutz',
    'sektor', 'sicht', 'signal', 'sonne', 'spalt', 'spur', 'stahl', 'start', 'staub', 'stern',
    'strom', 'sturm', 'system', 'takt', 'tank', 'team', 'tiefe', 'tor', 'turm', 'uhr',
    'volt', 'wall', 'wand', 'welle', 'welt', 'werk', 'wind', 'zone', 'zug', 'zunder'
  ],
  medium: [
    'abfahrt', 'abstand', 'abwehr', 'antrieb', 'arbeits', 'aufbau', 'auftrag', 'ausgang',
    'bahnhof', 'balken', 'batterie', 'bauteil', 'befehl', 'bereich', 'betrieb', 'bildung',
    'bremse', 'brucke', 'bunker', 'chancen', 'dammung', 'defekt', 'dichte', 'dienst',
    'einheit', 'energie', 'entwurf', 'erfolg', 'fabrik', 'fahrer', 'faktor', 'fehler',
    'fenster', 'flieger', 'flotte', 'format', 'formel', 'funken', 'fusion', 'galaxie',
    'gebiet', 'geflecht', 'gefahr', 'gelenk', 'german', 'geschos', 'gipfel', 'gleiter',
    'grenze', 'gruppe', 'hangar', 'himmel', 'horizont', 'impuls', 'jager', 'kammer',
    'kanone', 'kapsel', 'katalog', 'kinetic', 'kompass', 'kontakt', 'krater', 'kreisel',
    'kristal', 'ladung', 'landung', 'leitung', 'lenkung', 'magnet', 'matrix', 'meister',
    'meldung', 'meteor', 'mission', 'modell', 'monitor', 'muster', 'nebel', 'neutron',
    'niveau', 'notfall', 'nuklear', 'optisch', 'orbital', 'panzer', 'parsec', 'patrol',
    'planet', 'plasma', 'portal', 'prisma', 'prozess', 'pulsar', 'quadrat', 'quelle',
    'rakete', 'reaktor', 'reflex', 'reparat', 'reserve', 'riegel', 'roboter', 'ruckzug',
    'satellit', 'scanner', 'schalter', 'scharf', 'schatten', 'schleuse', 'schock', 'schuss',
    'sender', 'sensor', 'spiegel', 'spirale', 'sprung', 'stachel', 'station', 'steuer',
    'strahler', 'strecke', 'stufen', 'systeme', 'taktik', 'technik', 'tempel', 'turbine'
  ],
  long: [
    'abfangjager', 'abriegelung', 'absicherung', 'alarmstufe', 'anflugbahn', 'antriebsart',
    'astrophysik', 'atmosphare', 'ausrichtung', 'automatisch', 'bahnelement', 'beschleuniger',
    'bestrahlung', 'brennstab', 'druckkabine', 'einsatzplan', 'elektromagnet', 'empfangsgerat',
    'endgeschwindigkeit', 'energiequelle', 'entfernung', 'explosionen', 'feindkontakt',
    'fernsteuerung', 'flugbahnen', 'flugsicherung', 'frequenzband', 'funkverkehr', 'gegenangriff',
    'generatorraum', 'geschwindigkeit', 'gleichgewicht', 'gravitation', 'gyroskope', 'hauptrechner',
    'hitzeschild', 'hochspannung', 'hyperantrieb', 'impulsgeber', 'innenraum', 'interceptor',
    'kalibrierung', 'kapselung', 'koordinaten', 'kraftfeld', 'kuhlsystem', 'landesystem',
    'laserkanone', 'lichtjahr', 'magnetfeld', 'manoverier', 'messstation', 'mikrochip',
    'navigation', 'observatorium', 'orbitalebene', 'plasmakern', 'projektil', 'raumfahrt',
    'raumschiff', 'raumstation', 'reichweite', 'satelliten', 'schutzschild', 'schwerkraft'
  ],
  elite: [
    'antimaterie', 'beschleunigung', 'elektromagnetisch', 'energieversorgung', 'fernmessung',
    'geschwindigkeits', 'gravitationsfeld', 'intergalaktisch', 'interplanetar', 'interstellar',
    'kommunikation', 'konfiguration', 'konstruktion', 'koordinatensystem', 'magnetosphare',
    'mikroprozessor', 'nanotechnologie', 'navigationssystem', 'neutralisation', 'optimierung',
    'raumschifffahrt', 'sicherheitssystem', 'synchronisation', 'telemetriedaten', 'thermodynamik',
    'triangulation', 'ubertragung', 'zielerfassung'
  ]
};

const BANKS: Record<LanguageCode, WordBank> = {
  en: ENGLISH,
  es: SPANISH,
  fr: FRENCH,
  de: GERMAN,
};

export const LANGUAGE_LABELS: Record<LanguageCode, string> = {
  en: 'English',
  es: 'Español',
  fr: 'Français',
  de: 'Deutsch',
};

export function getWordBank(lang: LanguageCode): WordBank {
  return BANKS[lang] || ENGLISH;
}

export function sanitizeWord(w: string): string {
  return w
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z]/g, '');
}

export function pickUniqueWord(
  lang: LanguageCode,
  tier: 'short' | 'medium' | 'long' | 'elite',
  activeWords: Set<string>,
  avoidStartLetters: boolean,
  rng: () => number = Math.random
): string {
  const bank = getWordBank(lang);
  const pool = bank[tier].map(sanitizeWord).filter((w) => w.length >= 2);
  const fallbackPool = [...bank.short, ...bank.medium, ...bank.long]
    .map(sanitizeWord)
    .filter((w) => w.length >= 2);

  const usedFirstLetters = new Set<string>();
  for (const w of activeWords) {
    if (w.length > 0) usedFirstLetters.add(w[0]);
  }

  // First pass: unique word and (if requested) unique starting letter
  let candidates = pool.filter((w) => !activeWords.has(w));
  if (avoidStartLetters) {
    const distinctStart = candidates.filter((w) => !usedFirstLetters.has(w[0]));
    if (distinctStart.length > 0) {
      candidates = distinctStart;
    }
  }

  if (candidates.length === 0) {
    candidates = fallbackPool.filter((w) => !activeWords.has(w));
  }
  if (candidates.length === 0) {
    candidates = pool;
  }

  const idx = Math.floor(rng() * candidates.length);
  return candidates[idx] || 'orbit';
}
