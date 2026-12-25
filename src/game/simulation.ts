import {
  ARMY_CAMP_UPGRADE_ORDER,
  ARMY_CAMP_UPGRADES,
  ArmyCampData,
  ArmyCampUpgradeKey,
  ArmyDuty,
  BUILD_ARMY_CAMP_WOOD_COST,
  BUILD_CARPENTRY_WOOD_COST,
  BUILD_PRISON_WOOD_COST,
  BUILD_COAL_MINE_WOOD_COST,
  BUILD_COAL_REFINERY_WOOD_COST,
  BUILD_COOKHOUSE_WOOD_COST,
  BUILD_DORM_WOOD_COST,
  BUILD_EXPORT_WOOD_COST,
  BUILD_GREENHOUSE_WOOD_COST,
  BUILD_HOSPITAL_WOOD_COST,
  BUILD_HUNTER_WOOD_COST,
  BUILD_SAWMILL_WOOD_COST,
  CARPENTRY_UPGRADE_ORDER,
  CARPENTRY_UPGRADES,
  CarpentryData,
  CarpentryUpgradeKey,
  CitizenHealthState,
  CitizenRecord,
  CitizenRole,
  COAL_MINE_UPGRADE_ORDER,
  COAL_MINE_UPGRADES,
  COAL_REFINERY_UPGRADE_ORDER,
  COAL_REFINERY_UPGRADES,
  CoalMineData,
  CoalMineUpgradeKey,
  CoalRefineryData,
  CoalRefineryUpgradeKey,
  COOKHOUSE_UPGRADE_ORDER,
  COOKHOUSE_UPGRADES,
  CookhouseData,
  CookhouseUpgradeKey,
  CustomRoadSegment,
  DORM_TIERS,
  DormData,
  DormTier,
  EXPORT_UPGRADE_ORDER,
  EXPORT_UPGRADES,
  ExportHouseData,
  ExportUpgradeKey,
  EXTERIOR_ITEM_ORDER,
  EXTERIOR_ITEMS,
  ExteriorItemKey,
  FURNACE_LEVELS,
  FurnaceLevel,
  GREENHOUSE_UPGRADE_ORDER,
  GREENHOUSE_UPGRADES,
  GreenhouseData,
  GreenhouseUpgradeKey,
  HOSPITAL_UPGRADE_ORDER,
  HOSPITAL_UPGRADES,
  HospitalData,
  HospitalUpgradeKey,
  HOUSE_STYLES,
  HouseStyle,
  HUNTER_UPGRADE_ORDER,
  HUNTER_UPGRADES,
  HunterLodgeData,
  HunterUpgradeKey,
  INTERIOR_ITEM_ORDER,
  INTERIOR_ITEMS,
  InteriorItemKey,
  InteriorLevel,
  OCCUPATION_SALARIES,
  PRISON_UPGRADE_ORDER,
  PRISON_UPGRADES,
  PrisonData,
  PrisonUpgradeKey,
  RadialPlot,
  RoomAdvice,
  SAWMILL_UPGRADE_ORDER,
  SAWMILL_UPGRADES,
  SawmillData,
  SawmillUpgradeKey,
  SchedulePhase,
  WarmthBand,
  WeatherType
} from './types';

const GREENHOUSE_NAMES = [
  'Sunspire Conservatory',
  'Frostbloom Glasshouse',
  'Hearthvale Gardens',
  'Botanical Dome One',
  'Emerald Seedhouse'
];

const PRISON_NAMES = [
  'Ironcell Guardhouse',
  'Northwall Prison',
  'Crater Citadel Jail',
  'Frostlock Detention Hall',
  'Stonekeep Cells'
];

const ARMY_CAMP_NAMES = [
  'Ironwatch Garrison',
  'Northgate Outpost',
  'Frostguard Barracks',
  'Crater Sentinel Camp',
  'Shieldwall Command'
];

const COAL_MINE_NAMES = [
  'Deepseam Coal Mine',
  'Ironshaft Colliery',
  'Frostvein Excavation',
  'Blackrock Drillworks',
  'Northpit Coalworks'
];

const COAL_REFINERY_NAMES = [
  'Emberforge Coal Refinery',
  'Crater Coking Works',
  'Highburn Briquette Hall',
  'Obsidian Steam Refinery',
  'Sootspire Fuel Foundry'
];

const HOSPITAL_NAMES = [
  'Frosthaven General Hospital',
  'Northstar Infirmary',
  'Redcross Medical Hall',
  'Glacier Mercy Clinic',
  'Solstice Sanatorium'
];

const EXPORT_HOUSE_NAMES = [
  'Crater Export Depot',
  'Northgate Freight House',
  'Frostline Trade Hall',
  'Caravan Dispatch Depot',
  'Merchant Gatehouse'
];

const SAWMILL_NAMES = [
  'GreenCross Medical Store',
  'CityCare 24/7 Pharmacy',
  'Nordic MedMart',
  'Apex Rx Pharmacy',
  'Central Medical Store'
];

const CARPENTRY_NAMES = [
  'First City Bank',
  'Nordic Reserve Bank',
  'Frosthaven Trust Bank',
  'Central Savings Bank',
  'Apex Metro Bank'
];

const COOKHOUSE_NAMES = [
  'Burger King #1',
  'Burger King Plaza',
  'Burger King Central',
  'Burger King North',
  'Burger King Express'
];

const HUNTER_LODGE_NAMES = [
  'Northwind Hunters Lodge',
  'Frostfang Butchery',
  'Caribou Ridge Outpost',
  'Pinecrest Smokehouse',
  'Timberwolf Hunting Post',
  'Glacier Trail Workshop'
];

const DORM_NAMES = [
  'Hearthside Cabin',
  'Northwind Dorm',
  'Timberwatch Shelter',
  'Ember-Row Bunk',
  'Frostpine House',
  'Lanternrest Dorm',
  'Snowdrift Quarters',
  'Crater-Rim Shelter',
  'Ironhearth House',
  'Polaris Bunk',
  'Glacierview Dorm',
  'Sprucehaven House',
  'Cinderpath Shelter',
  'Borealis Quarters',
  'Sleetguard Dorm',
  'Ashwood Cabin',
  'Icebreak House',
  'Solstice Shelter',
  'Driftwood Dorm',
  'Summit Hearth'
];

const CITIZEN_NAMES = [
  'Erik Lind',
  'Maren Solberg',
  'Tomasz Kowal',
  'Freja Holm',
  'Henrik Dahl',
  'Anya Orlov',
  'Soren Berg',
  'Klara Novak',
  'Lukas Brandt',
  'Astrid Vester',
  'Mikhail Volkov',
  'Signe Nyman',
  'Jonas Falk',
  'Ingrid Storm',
  'Pavel Moroz',
  'Linnea Lindqvist',
  'Oskar Halvorsen',
  'Nadia Sokolov',
  'Viktor Strand',
  'Elin Frost',
  'Matteo Rossi',
  'Hannah Beck',
  'Kamil Zielinski',
  'Tove Ekstrom',
  'Bjorn Lindholm',
  'katja Petrov',
  'Nils Solvang',
  'Alva Nygaard',
  'Darek Nowak',
  'Yuki Sato',
  'Rolf Bergstrom',
  'Maja Lind',
  'Stellan Holm',
  'Sora Takahashi',
  'Ida Kristensen',
  'Leif Strand'
];

export interface CookhouseAdvice {
  upgradeKey: CookhouseUpgradeKey | null;
  urgent: boolean;
  needsExpansion: boolean;
  message: string;
}

export interface CookhouseSizeSpec {
  stage: 1 | 2 | 3 | 4;
  label: string;
  width: number;
  depth: number;
  tableRows: 1 | 2 | 3;
  colsPerSide: number;
  tableLength: number;
  seatCapacity: number;
}

/**
 * Computes the physical Cookhouse building size & table expansion stage
 * according to total village population AND dining hall upgrades!
 * Strictly stays within plot bounds (width <= 7.1, depth <= 5.0 -> never overlaps roads!).
 */
export function getCookhouseSizeSpec(
  totalCitizens: number,
  diningLevel: number
): CookhouseSizeSpec {
  // Effective growth rises automatically with population AND unlocks larger hall polish with upgrades
  const popStage =
    totalCitizens > 20 ? 4 : totalCitizens > 12 ? 3 : totalCitizens > 6 ? 2 : 1;
  const stage = Math.max(popStage, Math.min(3, diningLevel)) as 1 | 2 | 3 | 4;

  if (stage === 1) {
    return {
      stage: 1,
      label: 'Compact Kitchen (5.2×3.8m)',
      width: 5.2,
      depth: 3.8,
      tableRows: 1,
      colsPerSide: 3,
      tableLength: 1.85,
      seatCapacity: 6
    };
  }
  if (stage === 2) {
    return {
      stage: 2,
      label: 'Mess Hall (6.1×4.4m)',
      width: 6.1,
      depth: 4.4,
      tableRows: 2,
      colsPerSide: 4,
      tableLength: 2.48,
      seatCapacity: 16
    };
  }
  if (stage === 3) {
    return {
      stage: 3,
      label: 'Grand Refectory (6.8×4.8m)',
      width: 6.8,
      depth: 4.8,
      tableRows: 3,
      colsPerSide: 5,
      tableLength: 2.98,
      seatCapacity: 30
    };
  }
  return {
    stage: 4,
    label: 'Feast Hall (7.1×5.0m)',
    width: 7.1,
    depth: 5.0,
    tableRows: 3,
    colsPerSide: 6,
    tableLength: 3.28,
    seatCapacity: 36
  };
}

export interface ToastEvent {
  text: string;
  tone: 'info' | 'warn' | 'success';
}

export interface FactorySizeSpec {
  stage: 1 | 2 | 3 | 4;
  label: string;
  width: number;
  depth: number;
}

/**
 * Dynamic expansion sizing for both the Sawmill (Wood-Cutting House) and the
 * Carpentry Workshop (Chair & Table Factory) based on assigned workers & machine tier!
 * Strictly stays inside plot bounds (width <= 7.1, depth <= 5.0 -> zero road/building overlap!).
 */
export function getFactorySizeSpec(
  assignedWorkers: number,
  primaryLevel: number
): FactorySizeSpec {
  const stage = Math.min(
    4,
    Math.max(1, assignedWorkers >= 4 ? 4 : assignedWorkers >= 3 ? 3 : assignedWorkers >= 2 ? 2 : 1, primaryLevel)
  ) as 1 | 2 | 3 | 4;

  if (stage === 1) {
    return { stage: 1, label: 'Stage 1 (5.4×3.9m)', width: 5.4, depth: 3.9 };
  }
  if (stage === 2) {
    return { stage: 2, label: 'Stage 2 (6.1×4.4m)', width: 6.1, depth: 4.4 };
  }
  if (stage === 3) {
    return { stage: 3, label: 'Stage 3 (6.7×4.8m)', width: 6.7, depth: 4.8 };
  }
  return { stage: 4, label: 'Stage 4 (7.1×5.0m)', width: 7.1, depth: 5.0 };
}

export class SettlementSimulation {
  coal = 9999;
  wood = 9999;
  gold = 0; // Earned by exporting packed chairs & tables via the Horse-Drawn Wagon!
  unlimitedResources = true;
  citizens = 0; // Fresh blank-slate start: build roads & your first house to welcome citizens!
  day = 1;
  timeOfDay = 10.5;
  weather: WeatherType = 'snowfall';
  weatherCountdown = 78;
  furnaceLevel: FurnaceLevel = 1;

  paused = false;
  speedMultiplier = 1;

  readonly plots: RadialPlot[] = [];
  readonly dorms: DormData[] = [];
  readonly hunterLodges: HunterLodgeData[] = [];
  readonly cookhouses: CookhouseData[] = [];
  readonly sawmills: SawmillData[] = [];
  readonly carpentries: CarpentryData[] = [];
  readonly exportHouses: ExportHouseData[] = [];
  readonly hospitals: HospitalData[] = [];
  readonly coalMines: CoalMineData[] = [];
  readonly coalRefineries: CoalRefineryData[] = [];
  readonly armyCamps: ArmyCampData[] = [];
  readonly prisons: PrisonData[] = [];
  readonly greenhouses: GreenhouseData[] = [];
  readonly customRoads: CustomRoadSegment[] = [];
  readonly citizenRoster: CitizenRecord[] = [];

  private nextDormCounter = 1;
  private nextRoadCounter = 1;
  private nextHunterCounter = 1;
  private nextCookhouseCounter = 1;
  private nextSawmillCounter = 1;
  private nextCarpentryCounter = 1;
  private nextExportCounter = 1;
  private nextHospitalCounter = 1;
  private nextCoalMineCounter = 1;
  private nextCoalRefineryCounter = 1;
  private nextArmyCampCounter = 1;
  private nextPrisonCounter = 1;
  private nextGreenhouseCounter = 1;
  private nextCitizenId = 1;
  private arrivalTimer = 0;
  private thermalAccum = 0;
  private lastPhase: SchedulePhase = 'morning_work';
  private onToast: (ev: ToastEvent) => void;

  constructor(onToast: (ev: ToastEvent) => void) {
    this.onToast = onToast;
    this.initRadialPlots();

    // Fresh blank-slate start: ZERO pre-built houses and ZERO pre-built roads!
    this.syncCitizenRoster();
    this.lastPhase = this.getSchedulePhase();
    this.recomputeThermalStates();
  }

  private initRadialPlots(): void {
    // Inner Warm Ring (r = 17.6): generous zero-overlap clearance to Inner Blvd (8.4), Middle Ring Road (24.8), & Diagonal Sidewalks!
    const innerCount = 8;
    for (let i = 0; i < innerCount; i++) {
      const angle = (i / innerCount) * Math.PI * 2 + Math.PI / 8;
      const radius = 17.6;
      this.plots.push({
        id: `inner-${i}`,
        ring: 'inner',
        angle,
        radius,
        x: Math.cos(angle) * radius,
        z: Math.sin(angle) * radius,
        dormId: null,
        hunterLodgeId: null,
        cookhouseId: null,
        sawmillId: null,
        carpentryId: null,
        exportHouseId: null,
        hospitalId: null,
        coalMineId: null,
        coalRefineryId: null,
        armyCampId: null,
        prisonId: null,
        greenhouseId: null
      });
    }

    // Outer Expansion Ring (r = 32.8): opens cleanly onto Middle Ring Road (24.8) & clears Outer Ring Road (40.4)!
    const outerCount = 12;
    for (let i = 0; i < outerCount; i++) {
      const angle = (i / outerCount) * Math.PI * 2;
      const radius = 32.8;
      this.plots.push({
        id: `outer-${i}`,
        ring: 'outer',
        angle,
        radius,
        x: Math.cos(angle) * radius,
        z: Math.sin(angle) * radius,
        dormId: null,
        hunterLodgeId: null,
        cookhouseId: null,
        sawmillId: null,
        carpentryId: null,
        exportHouseId: null,
        hospitalId: null,
        coalMineId: null,
        coalRefineryId: null,
        armyCampId: null,
        prisonId: null,
        greenhouseId: null
      });
    }

    // 3rd Far Expansion Ring (r = 48.2): opens cleanly onto Outer Ring Road (40.4) & clears Rim Road (55.2)!
    const farCount = 12;
    for (let i = 0; i < farCount; i++) {
      const angle = (i / farCount) * Math.PI * 2;
      const radius = 48.2;
      this.plots.push({
        id: `far-${i}`,
        ring: 'outer',
        angle,
        radius,
        x: Math.cos(angle) * radius,
        z: Math.sin(angle) * radius,
        dormId: null,
        hunterLodgeId: null,
        cookhouseId: null,
        sawmillId: null,
        carpentryId: null,
        exportHouseId: null,
        hospitalId: null,
        coalMineId: null,
        coalRefineryId: null,
        armyCampId: null,
        prisonId: null,
        greenhouseId: null
      });
    }
  }

  /**
   * Strict bed-only capacity: every citizen MUST have a real bed/bunk!
   * Lv.1 = 4 beds (2 double beds), Lv.2 = 6 beds (+Bay A upper bunk), Lv.3 = 8 beds (+Bay B upper bunk).
   */
  getDormCapacity(dorm: DormData): number {
    const base = HOUSE_STYLES[dorm.houseStyle ?? 'villa'].baseBeds;
    return base + INTERIOR_ITEMS.bed.levels[dorm.interior.bed].capacityBonus;
  }

  getDormExteriorWarmthBonus(dorm: DormData): number {
    let total = 0;
    for (const key of EXTERIOR_ITEM_ORDER) {
      total += EXTERIOR_ITEMS[key].levels[dorm.exterior[key]].warmthBonus;
    }
    return total;
  }

  getDormSnowMeltRadius(dorm: DormData): number {
    let radius = 4.4;
    for (const key of EXTERIOR_ITEM_ORDER) {
      radius += EXTERIOR_ITEMS[key].levels[dorm.exterior[key]].meltBonus;
    }
    return radius;
  }

  getDormExteriorScore(dorm: DormData): number {
    const sum = EXTERIOR_ITEM_ORDER.reduce((acc, k) => acc + dorm.exterior[k], 0);
    // Min sum = 5 (all Lv.1), Max sum = 15 (all Lv.3)
    return Math.round(((sum - 5) / 10) * 100);
  }

  private computeDormExteriorTier(dorm: DormData): DormTier {
    const sum = EXTERIOR_ITEM_ORDER.reduce((acc, k) => acc + dorm.exterior[k], 0);
    if (sum >= 13) return 3;
    if (sum >= 9) return 2;
    return 1;
  }

  getDormInteriorWarmthBonus(dorm: DormData): number {
    let total = 0;
    for (const key of INTERIOR_ITEM_ORDER) {
      total += INTERIOR_ITEMS[key].levels[dorm.interior[key]].warmthBonus;
    }
    return total;
  }

  getDormComfortScore(dorm: DormData): number {
    let total = 0;
    for (const key of INTERIOR_ITEM_ORDER) {
      total += INTERIOR_ITEMS[key].levels[dorm.interior[key]].comfortScore;
    }
    // Crafted tables & chairs from Carpentry Workshops boost comfort across every dorm!
    total += this.getSettlementFurnitureComfortBonus();
    return Math.min(100, total);
  }

  getSettlementFurnitureComfortBonus(): number {
    if (this.carpentries.length === 0) return 0;
    let bonus = 0;
    for (const cp of this.carpentries) {
      bonus += CARPENTRY_UPGRADES.showroom.levels[cp.upgrades.showroom].comfortBonus;
      if (cp.craftedGoods >= 6) bonus += 4;
    }
    return Math.min(18, bonus);
  }

  getTotalCapacity(): number {
    return this.dorms.reduce((sum, d) => sum + this.getDormCapacity(d), 0);
  }

  getAmbientTemp(): number {
    const sunAngle = ((this.timeOfDay - 6) / 24) * Math.PI * 2;
    const sunElev = Math.sin(sunAngle);
    const diurnal = sunElev * 7.5;
    const weatherOffset =
      this.weather === 'blizzard' ? -24 : this.weather === 'snowfall' ? -5 : 4;
    return Math.round(-20 + diurnal + weatherOffset);
  }

  getFurnaceHeatAtRadius(radius: number): number {
    const cfg = FURNACE_LEVELS[this.furnaceLevel];
    if (cfg.level === 0) return 0;
    if (radius <= cfg.warmRadius) {
      const falloff = 1 - (radius / cfg.warmRadius) * 0.25;
      return cfg.heatBonus * falloff;
    }
    const excess = radius - cfg.warmRadius;
    const fade = Math.max(0, 1 - excess / 12);
    return cfg.heatBonus * 0.6 * fade * fade;
  }

  getSchedulePhase(): SchedulePhase {
    const h = this.timeOfDay;
    if (h >= 21.5 || h < 5.5) return 'bedtime';
    if (h < 6.0) return 'morning';
    if (h < 12.0) return 'morning_work';
    if (h < 13.5) return 'lunch';
    if (h < 19.0) return 'afternoon_work';
    if (h < 20.5) return 'dinner';
    return 'evening';
  }

  getScheduleLabel(): string {
    const p = this.getSchedulePhase();
    if (p === 'bedtime') return 'Bedtime · Sleeping (21:30–05:30)';
    if (p === 'morning') return 'Dawn · Starting shift (05:30–06:00)';
    if (p === 'morning_work') return 'Morning work (06:00–12:00)';
    if (p === 'lunch') return 'Lunchtime · All citizens dining (12:00–13:30)';
    if (p === 'afternoon_work') return 'Afternoon work (13:30–19:00)';
    if (p === 'dinner') return 'Dinnertime · All citizens dining (19:00–20:30)';
    return 'Evening · Returning home (20:30–21:30)';
  }

  getActiveWorkersCount(): number {
    return this.citizenRoster.filter((c) => !c.isInside && c.healthState !== 'sick').length;
  }

  getSickCount(): number {
    return this.citizenRoster.filter((c) => c.healthState === 'sick').length;
  }

  getAverageComfort(): number {
    if (this.dorms.length === 0) return 0;
    return Math.round(
      this.dorms.reduce((sum, d) => sum + d.comfortScore, 0) / this.dorms.length
    );
  }

  recordCitizenDelivery(citizenId: number, kind: 'coal' | 'wood'): number {
    const citizen = this.citizenRoster.find((c) => c.id === citizenId);
    const dorm = citizen ? this.dorms.find((d) => d.id === citizen.dormId) : null;
    const energyFactor = citizen ? 0.75 + (citizen.energy / 100) * 0.45 : 1;
    const comfortFactor = dorm ? 1 + (dorm.comfortScore / 100) * 0.35 : 1;
    const amount = Math.max(2, Math.round(3.8 * energyFactor * comfortFactor));
    if (kind === 'coal') {
      this.coal += amount;
    } else {
      this.wood += amount;
    }
    return amount;
  }

  getCoalNetRatePerMin(): number {
    const burn = FURNACE_LEVELS[this.furnaceLevel].coalPerMinute;
    const miners = this.citizenRoster.filter(
      (c) => c.role === 'coal_miner' && !c.isInside && c.healthState !== 'sick'
    ).length;
    const weatherPenalty = this.weather === 'blizzard' ? 0.35 : 1;
    const gather = miners * 2.8 * weatherPenalty;
    return gather - burn;
  }

  getWoodRatePerMin(): number {
    const cutters = this.citizenRoster.filter(
      (c) => c.role === 'timber_cutter' && !c.isInside && c.healthState !== 'sick'
    ).length;
    const weatherPenalty = this.weather === 'blizzard' ? 0.35 : 1;
    return cutters * 2.6 * weatherPenalty;
  }

  getAverageWarmthBand(): WarmthBand {
    if (this.dorms.length === 0) return 'freezing';
    const avg =
      this.dorms.reduce((sum, d) => sum + d.interiorTemp, 0) / this.dorms.length;
    return this.classifyTemp(avg);
  }

  classifyTemp(tempC: number): WarmthBand {
    if (tempC >= 14) return 'warm';
    if (tempC >= 1) return 'chilly';
    if (tempC >= -12) return 'cold';
    return 'freezing';
  }

  toggleUnlimitedResources(): void {
    this.unlimitedResources = !this.unlimitedResources;
    if (this.unlimitedResources) {
      this.coal = Math.max(this.coal, 9999);
      this.wood = Math.max(this.wood, 9999);
      this.onToast({
        text: 'Sandbox mode enabled — unlimited coal and timber for testing',
        tone: 'info'
      });
    } else {
      this.coal = 180;
      this.wood = 140;
      this.onToast({
        text: 'Normal survival economy restored (180 coal, 140 timber)',
        tone: 'info'
      });
    }
  }

  setFurnaceLevel(level: FurnaceLevel): void {
    if (!this.unlimitedResources && level > 0 && this.coal < 1) {
      this.onToast({ text: 'No coal reserves left. Gather coal to ignite the furnace', tone: 'warn' });
      return;
    }
    this.furnaceLevel = level;
    this.recomputeThermalStates();
    this.onToast({
      text: `Furnace set to ${FURNACE_LEVELS[level].label} (${FURNACE_LEVELS[level].warmRadius.toFixed(0)} m warm zone)`,
      tone: level === 3 ? 'warn' : 'info'
    });
  }

  canBuildDorm(): boolean {
    return this.unlimitedResources || this.wood >= BUILD_DORM_WOOD_COST;
  }

  getTotalMeat(): number {
    return this.hunterLodges.reduce((sum, l) => sum + l.storedMeat, 0);
  }

  getHunterLodgeMaxWorkers(lodge: HunterLodgeData): number {
    return 2 + HUNTER_UPGRADES.gear.levels[lodge.upgrades.gear].workerSlotsBonus;
  }

  getHunterLodgeAssignedWorkers(lodgeId: string): CitizenRecord[] {
    return this.citizenRoster.filter((c) => c.role === 'hunter' && c.workplaceId === lodgeId);
  }

  getHunterLodgeMeatYield(lodge: HunterLodgeData): number {
    const base = HUNTER_UPGRADES.butcher.levels[lodge.upgrades.butcher].meatPerHunt;
    const mult = HUNTER_UPGRADES.storage.levels[lodge.upgrades.storage].yieldMultiplier;
    return Math.round(base * mult);
  }

  getHunterLodgeSpeedMult(lodge: HunterLodgeData): number {
    const gearSpd = HUNTER_UPGRADES.gear.levels[lodge.upgrades.gear].huntSpeedBonus;
    const butcherSpd = HUNTER_UPGRADES.butcher.levels[lodge.upgrades.butcher].huntSpeedBonus;
    return 1 + gearSpd + butcherSpd;
  }

  private computeHunterLodgeTier(lodge: HunterLodgeData): DormTier {
    const sum = HUNTER_UPGRADE_ORDER.reduce((acc, k) => acc + lodge.upgrades[k], 0);
    if (sum >= 13) return 3;
    if (sum >= 9) return 2;
    return 1;
  }

  canBuildHunterLodge(): boolean {
    return this.unlimitedResources || this.wood >= BUILD_HUNTER_WOOD_COST;
  }

  getTotalCookedMeals(): number {
    return this.cookhouses.reduce((sum, c) => sum + c.cookedMeals, 0);
  }

  getCookhouseMaxCooks(ch: CookhouseData): number {
    return 2 + COOKHOUSE_UPGRADES.kitchen.levels[ch.upgrades.kitchen].cookSlotsBonus;
  }

  getCookhouseMaxNightCooks(ch: CookhouseData): number {
    return this.getCookhouseMaxCooks(ch);
  }

  getCookhouseAssignedCooks(cookhouseId: string): CitizenRecord[] {
    return this.citizenRoster.filter((c) => c.role === 'cook' && c.workplaceId === cookhouseId);
  }

  getCookhouseDayCooks(cookhouseId: string): CitizenRecord[] {
    return this.citizenRoster.filter(
      (c) => c.role === 'cook' && c.workplaceId === cookhouseId && c.workShift !== 'night'
    );
  }

  getCookhouseNightCooks(cookhouseId: string): CitizenRecord[] {
    return this.citizenRoster.filter(
      (c) => c.role === 'cook' && c.workplaceId === cookhouseId && c.workShift === 'night'
    );
  }

  isCookhouseOpen247(cookhouseId: string): boolean {
    return this.getCookhouseNightCooks(cookhouseId).length > 0;
  }

  getCookhouseMealsPerBatch(ch: CookhouseData): number {
    return COOKHOUSE_UPGRADES.kitchen.levels[ch.upgrades.kitchen].mealsPerBatch;
  }

  getCookhouseSpeedMult(ch: CookhouseData): number {
    return (
      1 +
      COOKHOUSE_UPGRADES.kitchen.levels[ch.upgrades.kitchen].cookSpeedBonus +
      COOKHOUSE_UPGRADES.serving.levels[ch.upgrades.serving].cookSpeedBonus +
      COOKHOUSE_UPGRADES.larder.levels[ch.upgrades.larder].cookSpeedBonus
    );
  }

  getCookhouseCarryCapacity(ch: CookhouseData): number {
    return 6 + COOKHOUSE_UPGRADES.larder.levels[ch.upgrades.larder].carryMeatBonus;
  }

  getCookhouseMealQuality(ch: CookhouseData): number {
    let q = 38;
    for (const k of COOKHOUSE_UPGRADE_ORDER) {
      q += COOKHOUSE_UPGRADES[k].levels[ch.upgrades[k]].mealQualityBonus;
    }
    return q;
  }

  /**
   * Recommends Cookhouse expansions & upgrades as village population grows!
   */
  getCookhouseAdvice(ch: CookhouseData): CookhouseAdvice {
    const popPerHall = Math.ceil(this.citizens / Math.max(1, this.cookhouses.length));
    const diningComfortCap = ch.upgrades.dining === 1 ? 6 : ch.upgrades.dining === 2 ? 12 : 36;
    if (popPerHall > diningComfortCap && ch.upgrades.dining < 3) {
      const nextLvl = (ch.upgrades.dining + 1) as InteriorLevel;
      const nextCfg = COOKHOUSE_UPGRADES.dining.levels[nextLvl];
      return {
        upgradeKey: 'dining',
        urgent: true,
        needsExpansion: true,
        message: `Population (${this.citizens}) expanded the hall — upgrade Dining Hall to ${nextCfg.label} for upgraded long banquet tables`
      };
    }

    const batchSize = this.getCookhouseMealsPerBatch(ch);
    if (popPerHall > batchSize * 1.5 && ch.upgrades.kitchen < 3) {
      const nextLvl = (ch.upgrades.kitchen + 1) as InteriorLevel;
      const nextCfg = COOKHOUSE_UPGRADES.kitchen.levels[nextLvl];
      return {
        upgradeKey: 'kitchen',
        urgent: true,
        needsExpansion: true,
        message: `Growing crowd (${this.citizens} villagers) needs faster meals — upgrade Kitchen to ${nextCfg.label}`
      };
    }

    const upgradable = COOKHOUSE_UPGRADE_ORDER.filter((k) => ch.upgrades[k] < 3);
    if (upgradable.length === 0) {
      return {
        upgradeKey: null,
        urgent: false,
        needsExpansion: false,
        message: 'All cookhouse systems are at Max Lv.3 — ready for full village banquets'
      };
    }

    const lowest = upgradable.reduce((a, b) => (ch.upgrades[a] <= ch.upgrades[b] ? a : b));
    const nextCfg = COOKHOUSE_UPGRADES[lowest].levels[(ch.upgrades[lowest] + 1) as InteriorLevel];
    return {
      upgradeKey: lowest,
      urgent: false,
      needsExpansion: false,
      message: `Recommended upgrade: ${COOKHOUSE_UPGRADES[lowest].title.toLowerCase()} to ${nextCfg.label}`
    };
  }

  private computeCookhouseTier(ch: CookhouseData): DormTier {
    const sum = COOKHOUSE_UPGRADE_ORDER.reduce((acc, k) => acc + ch.upgrades[k], 0);
    if (sum >= 13) return 3;
    if (sum >= 9) return 2;
    return 1;
  }

  canBuildCookhouse(): boolean {
    return this.unlimitedResources || this.wood >= BUILD_COOKHOUSE_WOOD_COST;
  }

  isPlotEmpty(plot: RadialPlot): boolean {
    return (
      plot.dormId === null &&
      plot.hunterLodgeId === null &&
      plot.cookhouseId === null &&
      plot.sawmillId === null &&
      plot.carpentryId === null &&
      plot.exportHouseId === null &&
      plot.hospitalId === null &&
      plot.coalMineId === null &&
      plot.coalRefineryId === null &&
      plot.armyCampId === null &&
      plot.prisonId === null &&
      plot.greenhouseId === null
    );
  }

  establishCookhouseOnPlot(plotId: string): CookhouseData | null {
    const plot = this.plots.find((p) => p.id === plotId);
    if (!plot || !this.isPlotEmpty(plot)) {
      return null;
    }
    if (!this.unlimitedResources && this.wood < BUILD_COOKHOUSE_WOOD_COST) {
      this.onToast({
        text: `Need ${BUILD_COOKHOUSE_WOOD_COST} timber to establish a cookhouse`,
        tone: 'warn'
      });
      return null;
    }
    if (!this.unlimitedResources) {
      this.wood -= BUILD_COOKHOUSE_WOOD_COST;
    }

    const idx = this.nextCookhouseCounter++;
    const id = `cookhouse-${idx}`;
    const name = COOKHOUSE_NAMES[(idx - 1) % COOKHOUSE_NAMES.length];
    plot.cookhouseId = id;

    const ch: CookhouseData = {
      id,
      name,
      plotId: plot.id,
      ring: plot.ring,
      angle: plot.angle,
      radius: plot.radius,
      x: plot.x,
      z: plot.z,
      tier: 1,
      upgrades: {
        kitchen: 1,
        dining: 1,
        serving: 1,
        larder: 1,
        exterior: 1
      },
      rawMeatStock: 4, // small starter meat batch so cooks can begin cooking immediately
      cookedMeals: 6, // warm starter stew ready for first Lunch/Dinner
      totalMealsServed: 0,
      insideCooks: 0,
      insideDiners: 0,
      interiorTemp: 16,
      warmthBand: 'warm',
      buildProgress: 0.05
    };

    this.cookhouses.push(ch);
    this.recomputeThermalStates();
    this.onToast({
      text: `Opened ${ch.name}! Assign Day Shift crew (and optional Night Shift crew for 24/7 service)`,
      tone: 'success'
    });
    return ch;
  }

  assignCookToCookhouse(cookhouseId: string, shift: 'day' | 'night' = 'day'): boolean {
    const ch = this.cookhouses.find((c) => c.id === cookhouseId);
    if (!ch) return false;
    const shiftStaff =
      shift === 'night'
        ? this.getCookhouseNightCooks(cookhouseId)
        : this.getCookhouseDayCooks(cookhouseId);
    const maxSlots =
      shift === 'night' ? this.getCookhouseMaxNightCooks(ch) : this.getCookhouseMaxCooks(ch);
    if (shiftStaff.length >= maxSlots) {
      this.onToast({
        text: `${ch.name} ${shift === 'night' ? 'Night Shift' : 'Day Shift'} is full (${maxSlots}). Upgrade the kitchen for more slots`,
        tone: 'warn'
      });
      return false;
    }

    // Prefer reassigning a Miner/Cutter first, then fallback to a non-cook citizen
    const candidate =
      this.citizenRoster.find((c) => c.role === 'coal_miner' || c.role === 'timber_cutter') ??
      this.citizenRoster.find((c) => c.role !== 'cook');
    if (!candidate) {
      this.onToast({
        text: 'All citizens are already assigned to Burger King. Build more dorm beds for additional staff',
        tone: 'warn'
      });
      return false;
    }

    candidate.role = 'cook';
    candidate.workplaceId = ch.id;
    candidate.workShift = shift;
    this.onToast({
      text: `Assigned ${candidate.name} to ${ch.name} (${shift === 'night' ? 'Night Shift · 24/7' : 'Day Shift'})`,
      tone: 'success'
    });
    return true;
  }

  unassignCookFromCookhouse(cookhouseId: string, shift?: 'day' | 'night'): boolean {
    const assigned =
      shift === 'night'
        ? this.getCookhouseNightCooks(cookhouseId)
        : shift === 'day'
          ? this.getCookhouseDayCooks(cookhouseId)
          : this.getCookhouseAssignedCooks(cookhouseId);
    if (assigned.length === 0) return false;
    const worker = assigned[assigned.length - 1];
    worker.role = worker.id % 2 === 1 ? 'coal_miner' : 'timber_cutter';
    worker.workplaceId = null;
    worker.workShift = undefined;
    this.onToast({
      text: `Reassigned ${worker.name} back to ${worker.role === 'coal_miner' ? 'coal mining' : 'timber cutting'}`,
      tone: 'info'
    });
    return true;
  }

  canAffordCookhouseUpgrade(ch: CookhouseData, key: CookhouseUpgradeKey): boolean {
    const cur = ch.upgrades[key];
    if (cur >= 3) return false;
    if (this.unlimitedResources) return true;
    const nextCfg = COOKHOUSE_UPGRADES[key].levels[(cur + 1) as InteriorLevel];
    return this.wood >= nextCfg.woodCost && this.coal >= nextCfg.coalCost;
  }

  upgradeCookhouse(cookhouseId: string, key: CookhouseUpgradeKey): boolean {
    const ch = this.cookhouses.find((c) => c.id === cookhouseId);
    if (!ch) return false;
    const cur = ch.upgrades[key];
    if (cur >= 3) return false;

    const nextLvl = (cur + 1) as InteriorLevel;
    const def = COOKHOUSE_UPGRADES[key];
    const nextCfg = def.levels[nextLvl];

    if (
      !this.unlimitedResources &&
      (this.wood < nextCfg.woodCost || this.coal < nextCfg.coalCost)
    ) {
      this.onToast({
        text: `Need ${nextCfg.woodCost} timber${nextCfg.coalCost > 0 ? ` and ${nextCfg.coalCost} coal` : ''} for ${nextCfg.label}`,
        tone: 'warn'
      });
      return false;
    }
    if (!this.unlimitedResources) {
      this.wood -= nextCfg.woodCost;
      this.coal -= nextCfg.coalCost;
    }

    ch.upgrades[key] = nextLvl;
    ch.tier = this.computeCookhouseTier(ch);
    ch.buildProgress = 0.72;
    this.recomputeThermalStates();
    this.onToast({
      text: `${ch.name}: upgraded ${def.title.toLowerCase()} to ${nextCfg.label}`,
      tone: 'success'
    });
    return true;
  }

  upgradeAllCookhouse(cookhouseId: string): boolean {
    const ch = this.cookhouses.find((c) => c.id === cookhouseId);
    if (!ch) return false;
    const targetLvl: InteriorLevel = ch.tier === 1 ? 2 : 3;
    const toUpgrade = COOKHOUSE_UPGRADE_ORDER.filter((k) => ch.upgrades[k] < targetLvl);
    if (toUpgrade.length === 0) return false;

    let totalWood = 0;
    let totalCoal = 0;
    for (const k of toUpgrade) {
      const nextCfg = COOKHOUSE_UPGRADES[k].levels[(ch.upgrades[k] + 1) as InteriorLevel];
      totalWood += nextCfg.woodCost;
      totalCoal += nextCfg.coalCost;
    }
    if (!this.unlimitedResources && (this.wood < totalWood || this.coal < totalCoal)) {
      this.onToast({
        text: `Need ${totalWood} timber and ${totalCoal} coal to upgrade full cookhouse`,
        tone: 'warn'
      });
      return false;
    }
    if (!this.unlimitedResources) {
      this.wood -= totalWood;
      this.coal -= totalCoal;
    }
    for (const k of toUpgrade) {
      ch.upgrades[k] = targetLvl;
    }
    ch.tier = this.computeCookhouseTier(ch);
    ch.buildProgress = 0.48;
    this.recomputeThermalStates();
    this.onToast({
      text: `${ch.name} upgraded to Tier ${ch.tier} dining hall`,
      tone: 'success'
    });
    return true;
  }

  /**
   * Called when a Cook arrives at a Hunter's Lodge to pick up raw meat!
   */
  collectMeatFromLodge(lodgeId: string, maxAmount: number): number {
    const lodge = this.hunterLodges.find((l) => l.id === lodgeId);
    if (!lodge || lodge.storedMeat <= 0) return 0;
    const taken = Math.min(lodge.storedMeat, maxAmount);
    lodge.storedMeat -= taken;
    return taken;
  }

  depositMeatToCookhouse(cookhouseId: string, amount: number): void {
    const ch = this.cookhouses.find((c) => c.id === cookhouseId);
    if (!ch || amount <= 0) return;
    ch.rawMeatStock += amount;
  }

  /**
   * Converts 2 Raw Meat in the Cookhouse larder into hot cooked meals!
   * When fresh crops from a Greenhouse are stocked, cooks automatically blend 1 crop
   * into hearty Harvest Stew for +40% bonus meals!
   */
  cookMealBatch(cookhouseId: string): number {
    const ch = this.cookhouses.find((c) => c.id === cookhouseId);
    if (!ch || ch.rawMeatStock < 2) return 0;
    ch.rawMeatStock -= 2;
    let meals = this.getCookhouseMealsPerBatch(ch);
    const cropSource = this.greenhouses.find((g) => g.storedCrops >= 1);
    if (cropSource) {
      cropSource.storedCrops -= 1;
      cropSource.totalUsedByCook += 1;
      meals += Math.max(2, Math.round(meals * 0.4));
    }
    ch.cookedMeals += meals;
    return meals;
  }

  /**
   * Serves 1 Hot Meal to a dining villager during Lunch or Dinner!
   */
  serveMealToCitizen(cookhouseId: string, citizenId: number): boolean {
    const ch = this.cookhouses.find((c) => c.id === cookhouseId);
    const citizen = this.citizenRoster.find((c) => c.id === citizenId);
    if (!ch || !citizen) return false;
    if (ch.cookedMeals <= 0) return false;

    ch.cookedMeals -= 1;
    ch.totalMealsServed += 1;
    this.chargeCitizen(citizen, 12); // Citizen pays $12 from wallet/bank account for Burger King meal!
    const quality = this.getCookhouseMealQuality(ch);
    citizen.hunger = Math.min(100, citizen.hunger + quality);
    citizen.warmth = Math.min(100, citizen.warmth + 16);
    citizen.energy = Math.min(100, citizen.energy + 12);
    citizen.health = Math.min(100, citizen.health + 8);
    return true;
  }

  // ==================== SAWMILL (WOOD-CUTTING HOUSE) ====================

  getTotalStoredSawmillWood(): number {
    return this.sawmills.reduce((sum, s) => sum + s.storedWood, 0);
  }

  getSawmillMaxWorkers(sm: SawmillData): number {
    return 2 + SAWMILL_UPGRADES.sawbench.levels[sm.upgrades.sawbench].workerSlotsBonus;
  }

  getSawmillAssignedWorkers(sawmillId: string): CitizenRecord[] {
    return this.citizenRoster.filter((c) => c.role === 'sawyer' && c.workplaceId === sawmillId);
  }

  getSawmillDayWorkers(sawmillId: string): CitizenRecord[] {
    return this.citizenRoster.filter(
      (c) => c.role === 'sawyer' && c.workplaceId === sawmillId && c.workShift !== 'night'
    );
  }

  getSawmillNightWorkers(sawmillId: string): CitizenRecord[] {
    return this.citizenRoster.filter(
      (c) => c.role === 'sawyer' && c.workplaceId === sawmillId && c.workShift === 'night'
    );
  }

  getSawmillMaxNightWorkers(sm: SawmillData): number {
    return this.getSawmillMaxWorkers(sm);
  }

  getSawmillWoodYield(sm: SawmillData): number {
    const base =
      SAWMILL_UPGRADES.sawbench.levels[sm.upgrades.sawbench].woodPerCut +
      SAWMILL_UPGRADES.splitter.levels[sm.upgrades.splitter].woodPerCut;
    const mult = SAWMILL_UPGRADES.storage.levels[sm.upgrades.storage].yieldMultiplier;
    return Math.round(base * mult);
  }

  getSawmillSpeedMult(sm: SawmillData): number {
    return (
      1 +
      SAWMILL_UPGRADES.sawbench.levels[sm.upgrades.sawbench].cutSpeedBonus +
      SAWMILL_UPGRADES.splitter.levels[sm.upgrades.splitter].cutSpeedBonus
    );
  }

  private computeSawmillTier(sm: SawmillData): DormTier {
    const sum = SAWMILL_UPGRADE_ORDER.reduce((acc, k) => acc + sm.upgrades[k], 0);
    if (sum >= 13) return 3;
    if (sum >= 9) return 2;
    return 1;
  }

  canBuildSawmill(): boolean {
    return this.unlimitedResources || this.wood >= BUILD_SAWMILL_WOOD_COST;
  }

  establishSawmillOnPlot(plotId: string): SawmillData | null {
    const plot = this.plots.find((p) => p.id === plotId);
    if (!plot || !this.isPlotEmpty(plot)) return null;
    if (!this.unlimitedResources && this.wood < BUILD_SAWMILL_WOOD_COST) {
      this.onToast({
        text: `Need ${BUILD_SAWMILL_WOOD_COST} timber to establish a sawmill`,
        tone: 'warn'
      });
      return null;
    }
    if (!this.unlimitedResources) {
      this.wood -= BUILD_SAWMILL_WOOD_COST;
    }

    const idx = this.nextSawmillCounter++;
    const id = `sawmill-${idx}`;
    const name = SAWMILL_NAMES[(idx - 1) % SAWMILL_NAMES.length];
    plot.sawmillId = id;

    const sm: SawmillData = {
      id,
      name,
      plotId: plot.id,
      ring: plot.ring,
      angle: plot.angle,
      radius: plot.radius,
      x: plot.x,
      z: plot.z,
      tier: 1,
      upgrades: {
        sawbench: 1,
        splitter: 1,
        storage: 1,
        hearth: 1,
        exterior: 1
      },
      storedWood: 10, // starter stack so carpenters can begin right away
      rawLogStock: 3, // starter pine logs queued at the Sawmill log intake cradle
      totalCutWood: 0,
      insideCount: 0,
      interiorTemp: 13,
      warmthBand: 'chilly',
      buildProgress: 0.05
    };
    this.sawmills.push(sm);
    this.recomputeThermalStates();
    this.onToast({
      text: `Opened ${sm.name}! Assign Day Shift & Night Shift pharmacists for 24/7 medicine sales`,
      tone: 'success'
    });
    return sm;
  }

  assignSawyerToSawmill(sawmillId: string, shift: 'day' | 'night' = 'day'): boolean {
    const sm = this.sawmills.find((s) => s.id === sawmillId);
    if (!sm) return false;
    const shiftStaff =
      shift === 'night'
        ? this.getSawmillNightWorkers(sawmillId)
        : this.getSawmillDayWorkers(sawmillId);
    const maxSlots =
      shift === 'night' ? this.getSawmillMaxNightWorkers(sm) : this.getSawmillMaxWorkers(sm);
    if (shiftStaff.length >= maxSlots) {
      this.onToast({
        text: `${sm.name} ${shift === 'night' ? 'Night Shift' : 'Day Shift'} is full (${maxSlots})`,
        tone: 'warn'
      });
      return false;
    }
    const candidate =
      this.citizenRoster.find((c) => c.role === 'coal_miner' || c.role === 'timber_cutter') ??
      this.citizenRoster.find((c) => c.role !== 'sawyer');
    if (!candidate) {
      this.onToast({ text: 'No citizens available to assign as pharmacist', tone: 'warn' });
      return false;
    }
    candidate.role = 'sawyer';
    candidate.workplaceId = sm.id;
    candidate.workShift = shift;
    this.onToast({
      text: `Assigned ${candidate.name} to ${sm.name} (${shift === 'night' ? 'Night Shift · 24/7' : 'Day Shift'})`,
      tone: 'success'
    });
    return true;
  }

  unassignSawyerFromSawmill(sawmillId: string, shift?: 'day' | 'night'): boolean {
    const assigned =
      shift === 'night'
        ? this.getSawmillNightWorkers(sawmillId)
        : shift === 'day'
          ? this.getSawmillDayWorkers(sawmillId)
          : this.getSawmillAssignedWorkers(sawmillId);
    if (assigned.length === 0) return false;
    const w = assigned[assigned.length - 1];
    w.role = w.id % 2 === 1 ? 'coal_miner' : 'timber_cutter';
    w.workplaceId = null;
    w.workShift = undefined;
    this.onToast({
      text: `Reassigned ${w.name} back to ${w.role === 'coal_miner' ? 'coal mining' : 'timber cutting'}`,
      tone: 'info'
    });
    return true;
  }

  canAffordSawmillUpgrade(sm: SawmillData, key: SawmillUpgradeKey): boolean {
    const cur = sm.upgrades[key];
    if (cur >= 3) return false;
    if (this.unlimitedResources) return true;
    const nextCfg = SAWMILL_UPGRADES[key].levels[(cur + 1) as InteriorLevel];
    return this.wood >= nextCfg.woodCost && this.coal >= nextCfg.coalCost;
  }

  upgradeSawmill(sawmillId: string, key: SawmillUpgradeKey): boolean {
    const sm = this.sawmills.find((s) => s.id === sawmillId);
    if (!sm) return false;
    const cur = sm.upgrades[key];
    if (cur >= 3) return false;
    const nextLvl = (cur + 1) as InteriorLevel;
    const def = SAWMILL_UPGRADES[key];
    const nextCfg = def.levels[nextLvl];
    if (!this.unlimitedResources && (this.wood < nextCfg.woodCost || this.coal < nextCfg.coalCost)) {
      this.onToast({
        text: `Need ${nextCfg.woodCost} timber${nextCfg.coalCost > 0 ? ` and ${nextCfg.coalCost} coal` : ''} for ${nextCfg.label}`,
        tone: 'warn'
      });
      return false;
    }
    if (!this.unlimitedResources) {
      this.wood -= nextCfg.woodCost;
      this.coal -= nextCfg.coalCost;
    }
    sm.upgrades[key] = nextLvl;
    sm.tier = this.computeSawmillTier(sm);
    sm.buildProgress = 0.72;
    this.recomputeThermalStates();
    this.onToast({
      text: `${sm.name}: upgraded ${def.title.toLowerCase()} to ${nextCfg.label}`,
      tone: 'success'
    });
    return true;
  }

  upgradeAllSawmill(sawmillId: string): boolean {
    const sm = this.sawmills.find((s) => s.id === sawmillId);
    if (!sm) return false;
    const targetLvl: InteriorLevel = sm.tier === 1 ? 2 : 3;
    const toUpgrade = SAWMILL_UPGRADE_ORDER.filter((k) => sm.upgrades[k] < targetLvl);
    if (toUpgrade.length === 0) return false;
    let totalWood = 0;
    let totalCoal = 0;
    for (const k of toUpgrade) {
      const nextCfg = SAWMILL_UPGRADES[k].levels[(sm.upgrades[k] + 1) as InteriorLevel];
      totalWood += nextCfg.woodCost;
      totalCoal += nextCfg.coalCost;
    }
    if (!this.unlimitedResources && (this.wood < totalWood || this.coal < totalCoal)) {
      this.onToast({
        text: `Need ${totalWood} timber and ${totalCoal} coal to upgrade full sawmill`,
        tone: 'warn'
      });
      return false;
    }
    if (!this.unlimitedResources) {
      this.wood -= totalWood;
      this.coal -= totalCoal;
    }
    for (const k of toUpgrade) sm.upgrades[k] = targetLvl;
    sm.tier = this.computeSawmillTier(sm);
    sm.buildProgress = 0.48;
    this.recomputeThermalStates();
    this.onToast({ text: `${sm.name} upgraded to Tier ${sm.tier} lumber mill`, tone: 'success' });
    return true;
  }

  depositRawLogToSawmill(sawmillId: string, logs = 1): void {
    const sm = this.sawmills.find((s) => s.id === sawmillId);
    if (!sm) return;
    sm.rawLogStock = Math.min(24, sm.rawLogStock + logs);
  }

  recordSawmillCut(sawmillId: string, workerId: number): number {
    const sm = this.sawmills.find((s) => s.id === sawmillId);
    if (!sm) return 0;
    if (sm.rawLogStock > 0) sm.rawLogStock -= 1;
    const worker = this.citizenRoster.find((c) => c.id === workerId);
    const energyFactor = worker ? 0.8 + (worker.energy / 100) * 0.3 : 1;
    const amount = Math.max(4, Math.round(this.getSawmillWoodYield(sm) * energyFactor));
    sm.storedWood += amount;
    sm.totalCutWood += amount;
    // Also replenish general settlement timber pool
    this.wood += Math.round(amount * 0.5);
    return amount;
  }

  collectWoodFromSawmill(sawmillId: string, maxAmount: number): number {
    const sm = this.sawmills.find((s) => s.id === sawmillId);
    if (!sm || sm.storedWood <= 0) return 0;
    const taken = Math.min(sm.storedWood, maxAmount);
    sm.storedWood -= taken;
    return taken;
  }

  burnSawmillWoodInFurnace(sawmillId: string): number {
    const sm = this.sawmills.find((s) => s.id === sawmillId);
    if (!sm || sm.storedWood < 8) {
      this.onToast({ text: 'Need at least 8 stored cut wood to stoke the furnace', tone: 'warn' });
      return 0;
    }
    sm.storedWood -= 8;
    const fuelGain = 24 + sm.upgrades.splitter * 6;
    this.coal += fuelGain;
    this.onToast({
      text: `Burned 8 split firewood from ${sm.name} into the central furnace (+${fuelGain} fuel)`,
      tone: 'success'
    });
    return fuelGain;
  }

  // ==================== CARPENTRY WORKSHOP (FURNITURE & FIREWOOD FUEL) ====================

  getTotalCraftedGoods(): number {
    return this.carpentries.reduce((sum, cp) => sum + cp.craftedGoods, 0);
  }

  getTotalFirewoodBurned(): number {
    return this.carpentries.reduce((sum, cp) => sum + cp.firewoodBurned, 0);
  }

  getCarpentryMaxWorkers(cp: CarpentryData): number {
    return 2 + CARPENTRY_UPGRADES.bench.levels[cp.upgrades.bench].workerSlotsBonus;
  }

  getCarpentryAssignedWorkers(carpentryId: string): CitizenRecord[] {
    return this.citizenRoster.filter((c) => c.role === 'carpenter' && c.workplaceId === carpentryId);
  }

  getCarpentryGoodsPerCraft(cp: CarpentryData): number {
    return (
      CARPENTRY_UPGRADES.bench.levels[cp.upgrades.bench].goodsPerCraft +
      CARPENTRY_UPGRADES.lathe.levels[cp.upgrades.lathe].goodsPerCraft
    );
  }

  getCarpentryFuelPerCraft(cp: CarpentryData): number {
    return (
      CARPENTRY_UPGRADES.bench.levels[cp.upgrades.bench].fuelPerCraft +
      CARPENTRY_UPGRADES.kiln.levels[cp.upgrades.kiln].fuelPerCraft
    );
  }

  getCarpentrySpeedMult(cp: CarpentryData): number {
    return (
      1 +
      CARPENTRY_UPGRADES.bench.levels[cp.upgrades.bench].craftSpeedBonus +
      CARPENTRY_UPGRADES.lathe.levels[cp.upgrades.lathe].craftSpeedBonus +
      CARPENTRY_UPGRADES.kiln.levels[cp.upgrades.kiln].craftSpeedBonus
    );
  }

  private computeCarpentryTier(cp: CarpentryData): DormTier {
    const sum = CARPENTRY_UPGRADE_ORDER.reduce((acc, k) => acc + cp.upgrades[k], 0);
    if (sum >= 13) return 3;
    if (sum >= 9) return 2;
    return 1;
  }

  canBuildCarpentry(): boolean {
    return this.unlimitedResources || this.wood >= BUILD_CARPENTRY_WOOD_COST;
  }

  establishCarpentryOnPlot(plotId: string): CarpentryData | null {
    const plot = this.plots.find((p) => p.id === plotId);
    if (!plot || !this.isPlotEmpty(plot)) return null;
    if (!this.unlimitedResources && this.wood < BUILD_CARPENTRY_WOOD_COST) {
      this.onToast({
        text: `Need ${BUILD_CARPENTRY_WOOD_COST} timber to establish a carpentry workshop`,
        tone: 'warn'
      });
      return null;
    }
    if (!this.unlimitedResources) {
      this.wood -= BUILD_CARPENTRY_WOOD_COST;
    }

    const idx = this.nextCarpentryCounter++;
    const id = `carpentry-${idx}`;
    const name = CARPENTRY_NAMES[(idx - 1) % CARPENTRY_NAMES.length];
    plot.carpentryId = id;

    const cp: CarpentryData = {
      id,
      name,
      plotId: plot.id,
      ring: plot.ring,
      angle: plot.angle,
      radius: plot.radius,
      x: plot.x,
      z: plot.z,
      tier: 1,
      upgrades: {
        bench: 1,
        lathe: 1,
        kiln: 1,
        showroom: 1,
        exterior: 1
      },
      rawWoodStock: 9, // starter planks so carpenters can begin crafting tables & chairs immediately
      craftedGoods: 0,
      firewoodBurned: 0,
      insideCount: 0,
      interiorTemp: 14,
      warmthBand: 'warm',
      buildProgress: 0.05
    };
    this.carpentries.push(cp);
    this.recomputeThermalStates();
    this.onToast({
      text: `Established ${cp.name}. Assign carpenters to craft tables, chairs, and furnace firewood from sawmill lumber`,
      tone: 'success'
    });
    return cp;
  }

  assignCarpenterToWorkshop(carpentryId: string): boolean {
    const cp = this.carpentries.find((c) => c.id === carpentryId);
    if (!cp) return false;
    const assigned = this.getCarpentryAssignedWorkers(carpentryId);
    const maxSlots = this.getCarpentryMaxWorkers(cp);
    if (assigned.length >= maxSlots) {
      this.onToast({
        text: `${cp.name} is at max carpenter capacity (${maxSlots}). Upgrade workbenches for more slots`,
        tone: 'warn'
      });
      return false;
    }
    const candidate =
      this.citizenRoster.find((c) => c.role === 'coal_miner' || c.role === 'timber_cutter') ??
      this.citizenRoster.find((c) => c.role !== 'carpenter');
    if (!candidate) {
      this.onToast({ text: 'No citizens available to assign as carpenter', tone: 'warn' });
      return false;
    }
    candidate.role = 'carpenter';
    candidate.workplaceId = cp.id;
    this.onToast({
      text: `Assigned ${candidate.name} to craft woodwork at ${cp.name}`,
      tone: 'success'
    });
    return true;
  }

  unassignCarpenterFromWorkshop(carpentryId: string): boolean {
    const assigned = this.getCarpentryAssignedWorkers(carpentryId);
    if (assigned.length === 0) return false;
    const w = assigned[assigned.length - 1];
    w.role = w.id % 2 === 1 ? 'coal_miner' : 'timber_cutter';
    w.workplaceId = null;
    this.onToast({
      text: `Reassigned ${w.name} back to ${w.role === 'coal_miner' ? 'coal mining' : 'timber cutting'}`,
      tone: 'info'
    });
    return true;
  }

  canAffordCarpentryUpgrade(cp: CarpentryData, key: CarpentryUpgradeKey): boolean {
    const cur = cp.upgrades[key];
    if (cur >= 3) return false;
    if (this.unlimitedResources) return true;
    const nextCfg = CARPENTRY_UPGRADES[key].levels[(cur + 1) as InteriorLevel];
    return this.wood >= nextCfg.woodCost && this.coal >= nextCfg.coalCost;
  }

  upgradeCarpentry(carpentryId: string, key: CarpentryUpgradeKey): boolean {
    const cp = this.carpentries.find((c) => c.id === carpentryId);
    if (!cp) return false;
    const cur = cp.upgrades[key];
    if (cur >= 3) return false;
    const nextLvl = (cur + 1) as InteriorLevel;
    const def = CARPENTRY_UPGRADES[key];
    const nextCfg = def.levels[nextLvl];
    if (!this.unlimitedResources && (this.wood < nextCfg.woodCost || this.coal < nextCfg.coalCost)) {
      this.onToast({
        text: `Need ${nextCfg.woodCost} timber${nextCfg.coalCost > 0 ? ` and ${nextCfg.coalCost} coal` : ''} for ${nextCfg.label}`,
        tone: 'warn'
      });
      return false;
    }
    if (!this.unlimitedResources) {
      this.wood -= nextCfg.woodCost;
      this.coal -= nextCfg.coalCost;
    }
    cp.upgrades[key] = nextLvl;
    cp.tier = this.computeCarpentryTier(cp);
    cp.buildProgress = 0.72;
    this.recomputeThermalStates();
    this.onToast({
      text: `${cp.name}: upgraded ${def.title.toLowerCase()} to ${nextCfg.label}`,
      tone: 'success'
    });
    return true;
  }

  upgradeAllCarpentry(carpentryId: string): boolean {
    const cp = this.carpentries.find((c) => c.id === carpentryId);
    if (!cp) return false;
    const targetLvl: InteriorLevel = cp.tier === 1 ? 2 : 3;
    const toUpgrade = CARPENTRY_UPGRADE_ORDER.filter((k) => cp.upgrades[k] < targetLvl);
    if (toUpgrade.length === 0) return false;
    let totalWood = 0;
    let totalCoal = 0;
    for (const k of toUpgrade) {
      const nextCfg = CARPENTRY_UPGRADES[k].levels[(cp.upgrades[k] + 1) as InteriorLevel];
      totalWood += nextCfg.woodCost;
      totalCoal += nextCfg.coalCost;
    }
    if (!this.unlimitedResources && (this.wood < totalWood || this.coal < totalCoal)) {
      this.onToast({
        text: `Need ${totalWood} timber and ${totalCoal} coal to upgrade full carpentry shop`,
        tone: 'warn'
      });
      return false;
    }
    if (!this.unlimitedResources) {
      this.wood -= totalWood;
      this.coal -= totalCoal;
    }
    for (const k of toUpgrade) cp.upgrades[k] = targetLvl;
    cp.tier = this.computeCarpentryTier(cp);
    cp.buildProgress = 0.48;
    this.recomputeThermalStates();
    this.onToast({ text: `${cp.name} upgraded to Tier ${cp.tier} craft hall`, tone: 'success' });
    return true;
  }

  depositWoodToCarpentry(carpentryId: string, amount: number): void {
    const cp = this.carpentries.find((c) => c.id === carpentryId);
    if (!cp || amount <= 0) return;
    cp.rawWoodStock += amount;
  }

  /**
   * Consumes 3 cut lumber planks -> crafts Tables & Chairs AND produces Seasoned Firewood
   * that automatically burns in the Central Furnace (+coal fuel)!
   */
  completeCarpentryCraft(carpentryId: string): { goods: number; fuel: number } {
    const cp = this.carpentries.find((c) => c.id === carpentryId);
    if (!cp || cp.rawWoodStock < 3) return { goods: 0, fuel: 0 };
    cp.rawWoodStock -= 3;
    const goods = this.getCarpentryGoodsPerCraft(cp);
    const fuel = this.getCarpentryFuelPerCraft(cp);
    cp.craftedGoods += goods;
    cp.firewoodBurned += fuel;
    this.coal += fuel; // seasoned firewood directly fuels & sustains the Central Furnace!
    this.recomputeThermalStates();
    return { goods, fuel };
  }

  /**
   * Called when an Export Packer collects finished tables & chairs from Carpentry!
   */
  collectFurnitureFromCarpentry(carpentryId: string, maxAmount: number): number {
    const cp = this.carpentries.find((c) => c.id === carpentryId);
    if (!cp || cp.craftedGoods <= 0) return 0;
    const taken = Math.min(cp.craftedGoods, maxAmount);
    cp.craftedGoods -= taken;
    return taken;
  }

  // ==================== EXPORT HOUSE (BOX PACKING & HORSE-DRAWN GOLD CARAVAN) ====================

  getTotalExportBoxesReady(): number {
    return this.exportHouses.reduce((sum, eh) => sum + eh.packedBoxes, 0);
  }

  hasAnyExportReady(): boolean {
    return this.exportHouses.some((eh) => this.canDispatchExport(eh));
  }

  getExportMaxWorkers(eh: ExportHouseData): number {
    return 2 + EXPORT_UPGRADES.packing.levels[eh.upgrades.packing].workerSlotsBonus;
  }

  getExportAssignedWorkers(exportId: string): CitizenRecord[] {
    return this.citizenRoster.filter((c) => c.role === 'exporter' && c.workplaceId === exportId);
  }

  getExportBoxCapacity(eh: ExportHouseData): number {
    return EXPORT_UPGRADES.storage.levels[eh.upgrades.storage].boxCapacity;
  }

  getExportGoldPerBox(eh: ExportHouseData): number {
    return (
      25 +
      EXPORT_UPGRADES.storage.levels[eh.upgrades.storage].goldPerBoxBonus +
      EXPORT_UPGRADES.wagon.levels[eh.upgrades.wagon].goldPerBoxBonus +
      EXPORT_UPGRADES.trade.levels[eh.upgrades.trade].goldPerBoxBonus
    );
  }

  getExportPackSpeedMult(eh: ExportHouseData): number {
    return (
      1 +
      EXPORT_UPGRADES.packing.levels[eh.upgrades.packing].packSpeedBonus +
      EXPORT_UPGRADES.trade.levels[eh.upgrades.trade].packSpeedBonus
    );
  }

  getExportWagonSpeed(eh: ExportHouseData): number {
    return 5.4 + EXPORT_UPGRADES.wagon.levels[eh.upgrades.wagon].wagonSpeedBonus;
  }

  private computeExportTier(eh: ExportHouseData): DormTier {
    const sum = EXPORT_UPGRADE_ORDER.reduce((acc, k) => acc + eh.upgrades[k], 0);
    if (sum >= 13) return 3;
    if (sum >= 9) return 2;
    return 1;
  }

  canBuildExportHouse(): boolean {
    return this.unlimitedResources || this.wood >= BUILD_EXPORT_WOOD_COST;
  }

  establishExportHouseOnPlot(plotId: string): ExportHouseData | null {
    const plot = this.plots.find((p) => p.id === plotId);
    if (!plot || !this.isPlotEmpty(plot)) return null;
    if (!this.unlimitedResources && this.wood < BUILD_EXPORT_WOOD_COST) {
      this.onToast({
        text: `Need ${BUILD_EXPORT_WOOD_COST} timber to establish an export house`,
        tone: 'warn'
      });
      return null;
    }
    if (!this.unlimitedResources) {
      this.wood -= BUILD_EXPORT_WOOD_COST;
    }

    const idx = this.nextExportCounter++;
    const id = `export-${idx}`;
    const name = EXPORT_HOUSE_NAMES[(idx - 1) % EXPORT_HOUSE_NAMES.length];
    plot.exportHouseId = id;

    const eh: ExportHouseData = {
      id,
      name,
      plotId: plot.id,
      ring: plot.ring,
      angle: plot.angle,
      radius: plot.radius,
      x: plot.x,
      z: plot.z,
      tier: 1,
      upgrades: {
        packing: 1,
        storage: 1,
        wagon: 1,
        trade: 1,
        exterior: 1
      },
      unpackedFurniture: 4, // small starter set so packers can begin crating right away
      unpackedCoal: 3, // starter briquette sack ready to box alongside furniture
      unpackedCrops: 2, // starter produce ready to crate alongside furniture & coal
      unpackedMeat: 2, // starter cured meat ready to barrel
      unpackedLumber: 2, // starter cut timber ready to bundle
      packedBoxes: 3, // 1 oak furniture + 1 coal + 1 crop/barrel ready to inspect!
      packedCoalBoxes: 1,
      packedCropBoxes: 1,
      packedMeatBoxes: 0,
      packedLumberBoxes: 0,
      maxBoxes: 10,
      wagonState: 'docked',
      totalExports: 0,
      totalGoldEarned: 0,
      insideCount: 0,
      interiorTemp: 13,
      warmthBand: 'chilly',
      buildProgress: 0.05
    };
    this.exportHouses.push(eh);
    this.recomputeThermalStates();
    this.onToast({
      text: `Established ${eh.name}. Assign packers to transfer chairs & tables from Carpentry, box them, and export for gold`,
      tone: 'success'
    });
    return eh;
  }

  assignExporterToHouse(exportId: string): boolean {
    const eh = this.exportHouses.find((e) => e.id === exportId);
    if (!eh) return false;
    const assigned = this.getExportAssignedWorkers(exportId);
    const maxSlots = this.getExportMaxWorkers(eh);
    if (assigned.length >= maxSlots) {
      this.onToast({
        text: `${eh.name} is at max packer capacity (${maxSlots}). Upgrade packing benches for more slots`,
        tone: 'warn'
      });
      return false;
    }
    const candidate =
      this.citizenRoster.find((c) => c.role === 'coal_miner' || c.role === 'timber_cutter') ??
      this.citizenRoster.find((c) => c.role !== 'exporter');
    if (!candidate) {
      this.onToast({ text: 'No citizens available to assign to export packing', tone: 'warn' });
      return false;
    }
    candidate.role = 'exporter';
    candidate.workplaceId = eh.id;
    this.onToast({
      text: `Assigned ${candidate.name} to pack export crates at ${eh.name}`,
      tone: 'success'
    });
    return true;
  }

  unassignExporterFromHouse(exportId: string): boolean {
    const assigned = this.getExportAssignedWorkers(exportId);
    if (assigned.length === 0) return false;
    const w = assigned[assigned.length - 1];
    w.role = w.id % 2 === 1 ? 'coal_miner' : 'timber_cutter';
    w.workplaceId = null;
    this.onToast({
      text: `Reassigned ${w.name} back to ${w.role === 'coal_miner' ? 'coal mining' : 'timber cutting'}`,
      tone: 'info'
    });
    return true;
  }

  canAffordExportUpgrade(eh: ExportHouseData, key: ExportUpgradeKey): boolean {
    const cur = eh.upgrades[key];
    if (cur >= 3) return false;
    if (this.unlimitedResources) return true;
    const nextCfg = EXPORT_UPGRADES[key].levels[(cur + 1) as InteriorLevel];
    return this.wood >= nextCfg.woodCost && this.coal >= nextCfg.coalCost;
  }

  upgradeExportHouse(exportId: string, key: ExportUpgradeKey): boolean {
    const eh = this.exportHouses.find((e) => e.id === exportId);
    if (!eh) return false;
    const cur = eh.upgrades[key];
    if (cur >= 3) return false;
    const nextLvl = (cur + 1) as InteriorLevel;
    const def = EXPORT_UPGRADES[key];
    const nextCfg = def.levels[nextLvl];
    if (!this.unlimitedResources && (this.wood < nextCfg.woodCost || this.coal < nextCfg.coalCost)) {
      this.onToast({
        text: `Need ${nextCfg.woodCost} timber${nextCfg.coalCost > 0 ? ` and ${nextCfg.coalCost} coal` : ''} for ${nextCfg.label}`,
        tone: 'warn'
      });
      return false;
    }
    if (!this.unlimitedResources) {
      this.wood -= nextCfg.woodCost;
      this.coal -= nextCfg.coalCost;
    }
    eh.upgrades[key] = nextLvl;
    eh.maxBoxes = this.getExportBoxCapacity(eh);
    eh.tier = this.computeExportTier(eh);
    eh.buildProgress = 0.72;
    this.recomputeThermalStates();
    this.onToast({
      text: `${eh.name}: upgraded ${def.title.toLowerCase()} to ${nextCfg.label}`,
      tone: 'success'
    });
    return true;
  }

  upgradeAllExportHouse(exportId: string): boolean {
    const eh = this.exportHouses.find((e) => e.id === exportId);
    if (!eh) return false;
    const targetLvl: InteriorLevel = eh.tier === 1 ? 2 : 3;
    const toUpgrade = EXPORT_UPGRADE_ORDER.filter((k) => eh.upgrades[k] < targetLvl);
    if (toUpgrade.length === 0) return false;
    let totalWood = 0;
    let totalCoal = 0;
    for (const k of toUpgrade) {
      const nextCfg = EXPORT_UPGRADES[k].levels[(eh.upgrades[k] + 1) as InteriorLevel];
      totalWood += nextCfg.woodCost;
      totalCoal += nextCfg.coalCost;
    }
    if (!this.unlimitedResources && (this.wood < totalWood || this.coal < totalCoal)) {
      this.onToast({
        text: `Need ${totalWood} timber and ${totalCoal} coal to upgrade full export house`,
        tone: 'warn'
      });
      return false;
    }
    if (!this.unlimitedResources) {
      this.wood -= totalWood;
      this.coal -= totalCoal;
    }
    for (const k of toUpgrade) eh.upgrades[k] = targetLvl;
    eh.maxBoxes = this.getExportBoxCapacity(eh);
    eh.tier = this.computeExportTier(eh);
    eh.buildProgress = 0.48;
    this.recomputeThermalStates();
    this.onToast({ text: `${eh.name} upgraded to Tier ${eh.tier} trade depot`, tone: 'success' });
    return true;
  }

  depositFurnitureToExport(exportId: string, amount: number): void {
    const eh = this.exportHouses.find((e) => e.id === exportId);
    if (!eh || amount <= 0) return;
    eh.unpackedFurniture += amount;
  }

  depositCoalToExport(exportId: string, amount: number): void {
    const eh = this.exportHouses.find((e) => e.id === exportId);
    if (!eh || amount <= 0) return;
    eh.unpackedCoal += amount;
  }

  depositCropsToExport(exportId: string, amount: number): void {
    const eh = this.exportHouses.find((e) => e.id === exportId);
    if (!eh || amount <= 0) return;
    eh.unpackedCrops += amount;
  }

  collectCropsForExport(maxAmount = 6): number {
    for (const gh of this.greenhouses) {
      if (gh.storedCrops >= 2) {
        const take = Math.min(gh.storedCrops, maxAmount);
        gh.storedCrops -= take;
        gh.totalExported += take;
        return take;
      }
    }
    return 0;
  }

  depositMeatToExport(exportId: string, amount: number): void {
    const eh = this.exportHouses.find((e) => e.id === exportId);
    if (!eh || amount <= 0) return;
    eh.unpackedMeat += amount;
  }

  collectMeatForExport(maxAmount = 4): number {
    for (const l of this.hunterLodges) {
      if (l.storedMeat >= 8) {
        const take = Math.min(l.storedMeat - 4, maxAmount);
        l.storedMeat -= take;
        return take;
      }
    }
    return 0;
  }

  depositLumberToExport(exportId: string, amount: number): void {
    const eh = this.exportHouses.find((e) => e.id === exportId);
    if (!eh || amount <= 0) return;
    eh.unpackedLumber += amount;
  }

  collectLumberForExport(maxAmount = 4): number {
    for (const sm of this.sawmills) {
      if (sm.storedWood >= 8) {
        const take = Math.min(sm.storedWood - 4, maxAmount);
        sm.storedWood -= take;
        return take;
      }
    }
    return 0;
  }

  collectCoalForExport(maxAmount = 6): number {
    for (const cr of this.coalRefineries) {
      if (cr.refinedCoalStock >= 3) {
        const take = Math.min(cr.refinedCoalStock, maxAmount);
        cr.refinedCoalStock -= take;
        return take;
      }
    }
    for (const cm of this.coalMines) {
      if (cm.rawCoalStock >= 3) {
        const take = Math.min(cm.rawCoalStock, maxAmount);
        cm.rawCoalStock -= take;
        return take;
      }
    }
    return 0;
  }

  /**
   * Packs 5 distinct trade commodities: Furniture Crate (2), Coal Freight Box (3),
   * Fresh Crop Crate (2), Cured Meat Barrel (2), OR Cut Timber Bundle (2)!
   */
  packExportBox(exportId: string): 'furniture' | 'coal' | 'crops' | 'meat' | 'lumber' | null {
    const eh = this.exportHouses.find((e) => e.id === exportId);
    if (!eh || eh.packedBoxes >= eh.maxBoxes) return null;

    let packedKind: 'furniture' | 'coal' | 'crops' | 'meat' | 'lumber' | null = null;
    const furnBoxes = Math.max(
      0,
      eh.packedBoxes - eh.packedCoalBoxes - eh.packedCropBoxes - eh.packedMeatBoxes - eh.packedLumberBoxes
    );
    const candidates: Array<{ kind: 'furniture' | 'coal' | 'crops' | 'meat' | 'lumber'; count: number; ready: boolean }> = (
      [
        { kind: 'furniture' as const, count: furnBoxes, ready: eh.unpackedFurniture >= 2 },
        { kind: 'coal' as const, count: eh.packedCoalBoxes, ready: eh.unpackedCoal >= 3 },
        { kind: 'crops' as const, count: eh.packedCropBoxes, ready: eh.unpackedCrops >= 2 },
        { kind: 'meat' as const, count: eh.packedMeatBoxes, ready: eh.unpackedMeat >= 2 },
        { kind: 'lumber' as const, count: eh.packedLumberBoxes, ready: eh.unpackedLumber >= 2 }
      ]
    ).filter((c) => c.ready);

    if (candidates.length === 0) return null;
    candidates.sort((a, b) => a.count - b.count);
    packedKind = candidates[0].kind;

    if (packedKind === 'furniture') eh.unpackedFurniture -= 2;
    else if (packedKind === 'coal') { eh.unpackedCoal -= 3; eh.packedCoalBoxes += 1; }
    else if (packedKind === 'crops') { eh.unpackedCrops -= 2; eh.packedCropBoxes += 1; }
    else if (packedKind === 'meat') { eh.unpackedMeat -= 2; eh.packedMeatBoxes += 1; }
    else if (packedKind === 'lumber') { eh.unpackedLumber -= 2; eh.packedLumberBoxes += 1; }
    eh.packedBoxes += 1;

    if (eh.packedBoxes >= eh.maxBoxes) {
      this.onToast({
        text: `${eh.name} is full (${eh.packedBoxes}/${eh.maxBoxes} boxes) — Export wagon is ready to dispatch for gold`,
        tone: 'success'
      });
    }
    return packedKind;
  }

  canDispatchExport(eh: ExportHouseData): boolean {
    return eh.packedBoxes >= eh.maxBoxes && eh.wagonState === 'docked';
  }

  /**
   * Loads all packed export crates onto the Horse-Drawn Wagon and sends it to the outside city!
   */
  dispatchExportWagon(exportId: string): number {
    const eh = this.exportHouses.find((e) => e.id === exportId);
    if (!eh || !this.canDispatchExport(eh)) return 0;
    const boxesSent = eh.packedBoxes;
    eh.packedBoxes = 0;
    eh.packedCoalBoxes = 0;
    eh.packedCropBoxes = 0;
    eh.packedMeatBoxes = 0;
    eh.packedLumberBoxes = 0;
    eh.wagonState = 'departing';
    const estGold = boxesSent * this.getExportGoldPerBox(eh);
    this.onToast({
      text: `Horse-drawn export wagon departed ${eh.name} with ${boxesSent} crates (est. +${estGold} gold)`,
      tone: 'info'
    });
    return boxesSent;
  }

  completeExportDelivery(exportId: string, boxesSent: number): number {
    const eh = this.exportHouses.find((e) => e.id === exportId);
    if (!eh) return 0;
    const goldEarned = Math.max(25, boxesSent * this.getExportGoldPerBox(eh));
    this.gold += goldEarned;
    eh.totalGoldEarned += goldEarned;
    eh.totalExports += 1;
    eh.wagonState = 'returning';
    this.onToast({
      text: `Shipment arrived at outside city — earned +${goldEarned} gold (${this.gold} total)`,
      tone: 'success'
    });
    return goldEarned;
  }

  completeWagonReturn(exportId: string): void {
    const eh = this.exportHouses.find((e) => e.id === exportId);
    if (!eh) return;
    eh.wagonState = 'docked';
  }

  // --- GRAND HOSPITAL / ARCTIC INFIRMARY SYSTEM ---

  getHospitalMaxBeds(h: HospitalData): number {
    return HOSPITAL_UPGRADES.beds.levels[h.upgrades.beds].bedCount;
  }

  getHospitalMaxDoctors(h: HospitalData): number {
    return HOSPITAL_UPGRADES.beds.levels[h.upgrades.beds].doctorSlots;
  }

  getHospitalMaxNightDoctors(h: HospitalData): number {
    return this.getHospitalMaxDoctors(h);
  }

  getHospitalAssignedDoctors(hospitalId: string): CitizenRecord[] {
    return this.citizenRoster.filter((c) => c.role === 'doctor' && c.workplaceId === hospitalId);
  }

  getHospitalDayDoctors(hospitalId: string): CitizenRecord[] {
    return this.citizenRoster.filter(
      (c) => c.role === 'doctor' && c.workplaceId === hospitalId && c.workShift !== 'night'
    );
  }

  getHospitalNightDoctors(hospitalId: string): CitizenRecord[] {
    return this.citizenRoster.filter(
      (c) => c.role === 'doctor' && c.workplaceId === hospitalId && c.workShift === 'night'
    );
  }

  getHospitalHealRate(h: HospitalData): number {
    let base = 4.2; // HP/sec with warm bed rest even before doctor bonus
    for (const k of HOSPITAL_UPGRADE_ORDER) {
      base += HOSPITAL_UPGRADES[k].levels[h.upgrades[k]].healRateBonus;
    }
    const doctorBonus = h.doctorsInside * 3.8;
    const medMult = h.medicineStock > 0 ? 1.35 : 0.8;
    return (base + doctorBonus) * medMult;
  }

  canBuildHospital(): boolean {
    return this.unlimitedResources || this.wood >= BUILD_HOSPITAL_WOOD_COST;
  }

  establishHospitalOnPlot(plotId: string): HospitalData | null {
    const plot = this.plots.find((p) => p.id === plotId);
    if (!plot || !this.isPlotEmpty(plot)) return null;
    if (!this.unlimitedResources && this.wood < BUILD_HOSPITAL_WOOD_COST) {
      this.onToast({
        text: `Need ${BUILD_HOSPITAL_WOOD_COST} timber to establish a hospital`,
        tone: 'warn'
      });
      return null;
    }
    if (!this.unlimitedResources) {
      this.wood -= BUILD_HOSPITAL_WOOD_COST;
    }
    const id = `hospital-${this.nextHospitalCounter}`;
    const name = HOSPITAL_NAMES[(this.nextHospitalCounter - 1) % HOSPITAL_NAMES.length];
    this.nextHospitalCounter += 1;
    plot.hospitalId = id;

    const h: HospitalData = {
      id,
      name,
      plotId: plot.id,
      ring: plot.ring,
      angle: plot.angle,
      radius: plot.radius,
      x: plot.x,
      z: plot.z,
      tier: 1,
      upgrades: {
        beds: 1,
        apothecary: 1,
        surgery: 1,
        hearth: 1,
        exterior: 1
      },
      medicineStock: 8,
      totalCured: 0,
      doctorsInside: 0,
      patientsInside: 0,
      maxBeds: 4,
      interiorTemp: 18,
      warmthBand: 'warm',
      buildProgress: 0.05
    };
    this.hospitals.push(h);
    this.recomputeThermalStates();
    this.onToast({
      text: `Established ${h.name}. Assign doctors to treat sick citizens and brew medicine`,
      tone: 'success'
    });
    return h;
  }

  assignDoctorToHospital(hospitalId: string, shift: 'day' | 'night' = 'day'): boolean {
    const h = this.hospitals.find((e) => e.id === hospitalId);
    if (!h) return false;
    const shiftDocs =
      shift === 'night'
        ? this.getHospitalNightDoctors(hospitalId)
        : this.getHospitalDayDoctors(hospitalId);
    const maxSlots =
      shift === 'night' ? this.getHospitalMaxNightDoctors(h) : this.getHospitalMaxDoctors(h);
    if (shiftDocs.length >= maxSlots) {
      this.onToast({
        text: `${h.name} ${shift === 'night' ? 'Night ER Shift' : 'Day Shift'} is full (${maxSlots})`,
        tone: 'warn'
      });
      return false;
    }

    const candidate =
      this.citizenRoster.find((c) => c.role === 'coal_miner') ??
      this.citizenRoster.find((c) => c.role === 'timber_cutter') ??
      this.citizenRoster.find((c) => c.role !== 'doctor');
    if (!candidate) return false;
    candidate.role = 'doctor';
    candidate.workplaceId = hospitalId;
    candidate.workShift = shift;
    candidate.activity =
      shift === 'night' ? 'Assigned to 24/7 Night ER shift' : 'Reporting to hospital Day shift';
    this.onToast({
      text: `Assigned Dr. ${candidate.name} to ${h.name} (${shift === 'night' ? 'Night ER · 24/7' : 'Day Shift'})`,
      tone: 'success'
    });
    return true;
  }

  unassignDoctorFromHospital(hospitalId: string, shift?: 'day' | 'night'): boolean {
    const assigned =
      shift === 'night'
        ? this.getHospitalNightDoctors(hospitalId)
        : shift === 'day'
          ? this.getHospitalDayDoctors(hospitalId)
          : this.getHospitalAssignedDoctors(hospitalId);
    if (assigned.length === 0) return false;
    const citizen = assigned[assigned.length - 1];
    citizen.role = citizen.id % 2 === 1 ? 'coal_miner' : 'timber_cutter';
    citizen.workplaceId = null;
    citizen.workShift = undefined;
    citizen.activity = 'Returning to gathering';
    return true;
  }

  canAffordHospitalUpgrade(h: HospitalData, key: HospitalUpgradeKey): boolean {
    const cur = h.upgrades[key];
    if (cur >= 3) return false;
    if (this.unlimitedResources) return true;
    const next = HOSPITAL_UPGRADES[key].levels[(cur + 1) as InteriorLevel];
    return this.wood >= next.woodCost && this.coal >= next.coalCost;
  }

  upgradeHospital(hospitalId: string, key: HospitalUpgradeKey): boolean {
    const h = this.hospitals.find((e) => e.id === hospitalId);
    if (!h || h.upgrades[key] >= 3) return false;
    if (!this.canAffordHospitalUpgrade(h, key)) return false;
    const nextLvl = (h.upgrades[key] + 1) as InteriorLevel;
    const cfg = HOSPITAL_UPGRADES[key].levels[nextLvl];
    if (!this.unlimitedResources) {
      this.wood -= cfg.woodCost;
      this.coal -= cfg.coalCost;
    }
    h.upgrades[key] = nextLvl;
    h.maxBeds = this.getHospitalMaxBeds(h);
    const minLvl = Math.min(...HOSPITAL_UPGRADE_ORDER.map((k) => h.upgrades[k]));
    h.tier = (minLvl >= 3 ? 3 : minLvl >= 2 ? 2 : 1) as DormTier;
    this.recomputeThermalStates();
    this.onToast({
      text: `${h.name}: upgraded ${HOSPITAL_UPGRADES[key].title} to Lv.${nextLvl} (${cfg.label})`,
      tone: 'success'
    });
    return true;
  }

  upgradeAllHospital(hospitalId: string): boolean {
    const h = this.hospitals.find((e) => e.id === hospitalId);
    if (!h) return false;
    const target = (Math.min(3, Math.min(...HOSPITAL_UPGRADE_ORDER.map((k) => h.upgrades[k])) + 1)) as InteriorLevel;
    let changed = false;
    for (const k of HOSPITAL_UPGRADE_ORDER) {
      while (h.upgrades[k] < target && this.canAffordHospitalUpgrade(h, k)) {
        if (this.upgradeHospital(hospitalId, k)) changed = true;
        else break;
      }
    }
    return changed;
  }

  brewMedicineBatch(hospitalId: string): number {
    const h = this.hospitals.find((e) => e.id === hospitalId);
    if (!h) return 0;
    const gain = 1 + h.upgrades.apothecary;
    h.medicineStock = Math.min(40, h.medicineStock + gain);
    return gain;
  }

  /**
   * Steadily heals a sick citizen lying in a Hospital bed.
   * Returns true on the frame the citizen reaches full recovery!
   */
  treatPatientInHospital(hospitalId: string, citizenId: number, dt: number): boolean {
    const h = this.hospitals.find((e) => e.id === hospitalId);
    const rec = this.citizenRoster.find((c) => c.id === citizenId);
    if (!h || !rec) return false;

    const healAmt = this.getHospitalHealRate(h) * dt;
    rec.health = Math.min(100, rec.health + healAmt);
    rec.warmth = Math.min(100, rec.warmth + 10 * dt);
    rec.energy = Math.min(100, rec.energy + 6 * dt);

    if (rec.health >= 98) {
      rec.health = 100;
      rec.healthState = 'healthy';
      if (h.medicineStock > 0) h.medicineStock -= 1;
      h.totalCured += 1;
      this.onToast({
        text: `${rec.name} recovered at ${h.name} and returned to duty`,
        tone: 'success'
      });
      return true;
    }
    if (rec.health >= 72 && rec.healthState === 'sick') {
      rec.healthState = 'chilled';
    }
    return false;
  }

  // --- COAL EXTRACTION MINE & COAL REFINERY PIPELINE ---

  canBuildCoalMine(): boolean {
    return this.unlimitedResources || this.wood >= BUILD_COAL_MINE_WOOD_COST;
  }

  getCoalMineMaxWorkers(cm: CoalMineData): number {
    return COAL_MINE_UPGRADES.drill.levels[cm.upgrades.drill].workerSlots;
  }

  getCoalMineAssignedWorkers(mineId: string): CitizenRecord[] {
    return this.citizenRoster.filter((c) => c.role === 'coal_factory_worker' && c.workplaceId === mineId);
  }

  getCoalMineYield(cm: CoalMineData): number {
    let y = 0;
    for (const k of COAL_MINE_UPGRADE_ORDER) {
      y += COAL_MINE_UPGRADES[k].levels[cm.upgrades[k]].coalYield;
    }
    return Math.max(6, y);
  }

  getCoalMineSpeedMult(cm: CoalMineData): number {
    let m = 1;
    for (const k of COAL_MINE_UPGRADE_ORDER) {
      m *= COAL_MINE_UPGRADES[k].levels[cm.upgrades[k]].speedMult;
    }
    return m;
  }

  establishCoalMineOnPlot(plotId: string): CoalMineData | null {
    const plot = this.plots.find((p) => p.id === plotId);
    if (!plot || !this.isPlotEmpty(plot)) return null;
    if (!this.unlimitedResources && this.wood < BUILD_COAL_MINE_WOOD_COST) {
      this.onToast({ text: `Need ${BUILD_COAL_MINE_WOOD_COST} timber to establish a coal mine`, tone: 'warn' });
      return null;
    }
    if (!this.unlimitedResources) this.wood -= BUILD_COAL_MINE_WOOD_COST;
    const id = `coalmine-${this.nextCoalMineCounter}`;
    const name = COAL_MINE_NAMES[(this.nextCoalMineCounter - 1) % COAL_MINE_NAMES.length];
    this.nextCoalMineCounter += 1;
    plot.coalMineId = id;
    const cm: CoalMineData = {
      id,
      name,
      plotId: plot.id,
      ring: plot.ring,
      angle: plot.angle,
      radius: plot.radius,
      x: plot.x,
      z: plot.z,
      tier: 1,
      upgrades: { drill: 1, conveyor: 1, crusher: 1, hearth: 1, exterior: 1 },
      rawCoalStock: 10, // starter ore hopper so refinery can start right away
      totalMined: 0,
      insideCount: 0,
      interiorTemp: 14,
      warmthBand: 'chilly',
      buildProgress: 0.05
    };
    this.coalMines.push(cm);
    this.recomputeThermalStates();
    this.onToast({ text: `Established ${cm.name}. Assign miners to extract & crush raw coal`, tone: 'success' });
    return cm;
  }

  assignCoalMineWorker(mineId: string): boolean {
    const cm = this.coalMines.find((e) => e.id === mineId);
    if (!cm || this.getCoalMineAssignedWorkers(mineId).length >= this.getCoalMineMaxWorkers(cm)) return false;
    const cand =
      this.citizenRoster.find((c) => c.role === 'coal_miner') ??
      this.citizenRoster.find((c) => c.role === 'timber_cutter') ??
      this.citizenRoster.find((c) => c.role !== 'coal_factory_worker');
    if (!cand) return false;
    cand.role = 'coal_factory_worker';
    cand.workplaceId = mineId;
    cand.activity = 'Heading to coal mine';
    return true;
  }

  unassignCoalMineWorker(mineId: string): boolean {
    const list = this.getCoalMineAssignedWorkers(mineId);
    if (list.length === 0) return false;
    const c = list[list.length - 1];
    c.role = c.id % 2 === 1 ? 'coal_miner' : 'timber_cutter';
    c.workplaceId = null;
    return true;
  }

  canAffordCoalMineUpgrade(cm: CoalMineData, key: CoalMineUpgradeKey): boolean {
    if (cm.upgrades[key] >= 3) return false;
    if (this.unlimitedResources) return true;
    const next = COAL_MINE_UPGRADES[key].levels[(cm.upgrades[key] + 1) as InteriorLevel];
    return this.wood >= next.woodCost && this.coal >= next.coalCost;
  }

  upgradeCoalMine(mineId: string, key: CoalMineUpgradeKey): boolean {
    const cm = this.coalMines.find((e) => e.id === mineId);
    if (!cm || !this.canAffordCoalMineUpgrade(cm, key)) return false;
    const nextLvl = (cm.upgrades[key] + 1) as InteriorLevel;
    const cfg = COAL_MINE_UPGRADES[key].levels[nextLvl];
    if (!this.unlimitedResources) {
      this.wood -= cfg.woodCost;
      this.coal -= cfg.coalCost;
    }
    cm.upgrades[key] = nextLvl;
    const minLvl = Math.min(...COAL_MINE_UPGRADE_ORDER.map((k) => cm.upgrades[k]));
    cm.tier = (minLvl >= 3 ? 3 : minLvl >= 2 ? 2 : 1) as DormTier;
    this.recomputeThermalStates();
    this.onToast({ text: `${cm.name}: upgraded ${COAL_MINE_UPGRADES[key].title} to Lv.${nextLvl}`, tone: 'success' });
    return true;
  }

  upgradeAllCoalMine(mineId: string): boolean {
    const cm = this.coalMines.find((e) => e.id === mineId);
    if (!cm) return false;
    const target = Math.min(3, Math.min(...COAL_MINE_UPGRADE_ORDER.map((k) => cm.upgrades[k])) + 1) as InteriorLevel;
    let changed = false;
    for (const k of COAL_MINE_UPGRADE_ORDER) {
      while (cm.upgrades[k] < target && this.canAffordCoalMineUpgrade(cm, k)) {
        if (this.upgradeCoalMine(mineId, k)) changed = true;
        else break;
      }
    }
    return changed;
  }

  recordCoalMineExtraction(mineId: string): number {
    const cm = this.coalMines.find((e) => e.id === mineId);
    if (!cm) return 0;
    const amt = this.getCoalMineYield(cm);
    cm.rawCoalStock += amt;
    cm.totalMined += amt;
    if (!this.unlimitedResources) this.coal += Math.round(amt * 0.5);
    return amt;
  }

  collectRawCoalFromMine(mineId: string, maxAmount: number): number {
    const cm = this.coalMines.find((e) => e.id === mineId);
    if (!cm || cm.rawCoalStock <= 0) return 0;
    const taken = Math.min(cm.rawCoalStock, maxAmount);
    cm.rawCoalStock -= taken;
    return taken;
  }

  burnRawCoalInFurnace(mineId: string): number {
    const cm = this.coalMines.find((e) => e.id === mineId);
    if (!cm || cm.rawCoalStock < 8) return 0;
    cm.rawCoalStock -= 8;
    if (!this.unlimitedResources) this.coal += 16;
    this.onToast({ text: `Fed 8 raw coal from ${cm.name} into the central furnace (+16 fuel)`, tone: 'success' });
    return 16;
  }

  canBuildCoalRefinery(): boolean {
    return this.unlimitedResources || this.wood >= BUILD_COAL_REFINERY_WOOD_COST;
  }

  getCoalRefineryMaxWorkers(cr: CoalRefineryData): number {
    return COAL_REFINERY_UPGRADES.kiln.levels[cr.upgrades.kiln].workerSlots;
  }

  getCoalRefineryAssignedWorkers(refineryId: string): CitizenRecord[] {
    return this.citizenRoster.filter((c) => c.role === 'coal_refiner' && c.workplaceId === refineryId);
  }

  getCoalRefineryYield(cr: CoalRefineryData): number {
    let y = 0;
    for (const k of COAL_REFINERY_UPGRADE_ORDER) {
      y += COAL_REFINERY_UPGRADES[k].levels[cr.upgrades[k]].refinedYield;
    }
    return Math.max(6, y);
  }

  getCoalRefinerySpeedMult(cr: CoalRefineryData): number {
    let m = 1;
    for (const k of COAL_REFINERY_UPGRADE_ORDER) {
      m *= COAL_REFINERY_UPGRADES[k].levels[cr.upgrades[k]].speedMult;
    }
    return m;
  }

  establishCoalRefineryOnPlot(plotId: string): CoalRefineryData | null {
    const plot = this.plots.find((p) => p.id === plotId);
    if (!plot || !this.isPlotEmpty(plot)) return null;
    if (!this.unlimitedResources && this.wood < BUILD_COAL_REFINERY_WOOD_COST) {
      this.onToast({ text: `Need ${BUILD_COAL_REFINERY_WOOD_COST} timber to establish a coal refinery`, tone: 'warn' });
      return null;
    }
    if (!this.unlimitedResources) this.wood -= BUILD_COAL_REFINERY_WOOD_COST;
    const id = `refinery-${this.nextCoalRefineryCounter}`;
    const name = COAL_REFINERY_NAMES[(this.nextCoalRefineryCounter - 1) % COAL_REFINERY_NAMES.length];
    this.nextCoalRefineryCounter += 1;
    plot.coalRefineryId = id;
    const cr: CoalRefineryData = {
      id,
      name,
      plotId: plot.id,
      ring: plot.ring,
      angle: plot.angle,
      radius: plot.radius,
      x: plot.x,
      z: plot.z,
      tier: 1,
      upgrades: { kiln: 1, press: 1, scrubber: 1, hearth: 1, exterior: 1 },
      rawCoalInput: 8,
      refinedCoalStock: 4,
      totalRefined: 0,
      totalBurned: 0,
      insideCount: 0,
      interiorTemp: 18,
      warmthBand: 'warm',
      buildProgress: 0.05
    };
    this.coalRefineries.push(cr);
    this.recomputeThermalStates();
    this.onToast({ text: `Established ${cr.name}. Assign refiners to process raw coal into high-grade briquettes`, tone: 'success' });
    return cr;
  }

  assignCoalRefiner(refineryId: string): boolean {
    const cr = this.coalRefineries.find((e) => e.id === refineryId);
    if (!cr || this.getCoalRefineryAssignedWorkers(refineryId).length >= this.getCoalRefineryMaxWorkers(cr)) return false;
    const cand =
      this.citizenRoster.find((c) => c.role === 'coal_miner') ??
      this.citizenRoster.find((c) => c.role === 'timber_cutter') ??
      this.citizenRoster.find((c) => c.role !== 'coal_refiner');
    if (!cand) return false;
    cand.role = 'coal_refiner';
    cand.workplaceId = refineryId;
    cand.activity = 'Heading to coal refinery';
    return true;
  }

  unassignCoalRefiner(refineryId: string): boolean {
    const list = this.getCoalRefineryAssignedWorkers(refineryId);
    if (list.length === 0) return false;
    const c = list[list.length - 1];
    c.role = c.id % 2 === 1 ? 'coal_miner' : 'timber_cutter';
    c.workplaceId = null;
    return true;
  }

  canAffordCoalRefineryUpgrade(cr: CoalRefineryData, key: CoalRefineryUpgradeKey): boolean {
    if (cr.upgrades[key] >= 3) return false;
    if (this.unlimitedResources) return true;
    const next = COAL_REFINERY_UPGRADES[key].levels[(cr.upgrades[key] + 1) as InteriorLevel];
    return this.wood >= next.woodCost && this.coal >= next.coalCost;
  }

  upgradeCoalRefinery(refineryId: string, key: CoalRefineryUpgradeKey): boolean {
    const cr = this.coalRefineries.find((e) => e.id === refineryId);
    if (!cr || !this.canAffordCoalRefineryUpgrade(cr, key)) return false;
    const nextLvl = (cr.upgrades[key] + 1) as InteriorLevel;
    const cfg = COAL_REFINERY_UPGRADES[key].levels[nextLvl];
    if (!this.unlimitedResources) {
      this.wood -= cfg.woodCost;
      this.coal -= cfg.coalCost;
    }
    cr.upgrades[key] = nextLvl;
    const minLvl = Math.min(...COAL_REFINERY_UPGRADE_ORDER.map((k) => cr.upgrades[k]));
    cr.tier = (minLvl >= 3 ? 3 : minLvl >= 2 ? 2 : 1) as DormTier;
    this.recomputeThermalStates();
    this.onToast({ text: `${cr.name}: upgraded ${COAL_REFINERY_UPGRADES[key].title} to Lv.${nextLvl}`, tone: 'success' });
    return true;
  }

  upgradeAllCoalRefinery(refineryId: string): boolean {
    const cr = this.coalRefineries.find((e) => e.id === refineryId);
    if (!cr) return false;
    const target = Math.min(3, Math.min(...COAL_REFINERY_UPGRADE_ORDER.map((k) => cr.upgrades[k])) + 1) as InteriorLevel;
    let changed = false;
    for (const k of COAL_REFINERY_UPGRADE_ORDER) {
      while (cr.upgrades[k] < target && this.canAffordCoalRefineryUpgrade(cr, k)) {
        if (this.upgradeCoalRefinery(refineryId, k)) changed = true;
        else break;
      }
    }
    return changed;
  }

  depositRawCoalToRefinery(refineryId: string, amount: number): void {
    const cr = this.coalRefineries.find((e) => e.id === refineryId);
    if (!cr) return;
    cr.rawCoalInput += amount;
  }

  completeCoalRefining(refineryId: string): number {
    const cr = this.coalRefineries.find((e) => e.id === refineryId);
    if (!cr || cr.rawCoalInput < 3) return 0;
    cr.rawCoalInput -= 3;
    const gained = this.getCoalRefineryYield(cr);
    cr.refinedCoalStock += gained;
    cr.totalRefined += gained;
    if (!this.unlimitedResources) this.coal += Math.round(gained * 1.4);
    return gained;
  }

  burnRefinedCoalInFurnace(refineryId: string): number {
    const cr = this.coalRefineries.find((e) => e.id === refineryId);
    if (!cr || cr.refinedCoalStock < 6) return 0;
    cr.refinedCoalStock -= 6;
    const fuel = 36 + cr.upgrades.kiln * 10;
    cr.totalBurned += fuel;
    if (!this.unlimitedResources) this.coal += fuel;
    this.onToast({ text: `Burned 6 refined briquettes from ${cr.name} (+${fuel} high-grade fuel)`, tone: 'success' });
    return fuel;
  }

  // --- ARMY CAMP / SECURITY GARRISON ---

  canBuildArmyCamp(): boolean {
    return this.unlimitedResources || this.wood >= BUILD_ARMY_CAMP_WOOD_COST;
  }

  getArmyCampMaxGuards(ac: ArmyCampData): number {
    return ARMY_CAMP_UPGRADES.barracks.levels[ac.upgrades.barracks].guardSlots;
  }

  getArmyCampAssignedGuards(campId: string): CitizenRecord[] {
    return this.citizenRoster.filter((c) => c.role === 'soldier' && c.workplaceId === campId);
  }

  getArmyCampSoldiersByDuty(campId: string): { patrol: number; guard: number; garrison: number } {
    const guards = this.getArmyCampAssignedGuards(campId);
    let patrol = 0;
    let guard = 0;
    let garrison = 0;
    for (const c of guards) {
      const duty = c.armyDuty ?? 'garrison';
      if (duty === 'patrol') patrol += 1;
      else if (duty === 'guard') guard += 1;
      else garrison += 1;
    }
    return { patrol, guard, garrison };
  }

  getArmyCampSecurity(ac: ArmyCampData): number {
    let sec = 16;
    for (const k of ARMY_CAMP_UPGRADE_ORDER) {
      sec += ARMY_CAMP_UPGRADES[k].levels[ac.upgrades[k]].securityBonus * 0.45;
    }
    const duties = this.getArmyCampSoldiersByDuty(ac.id);
    // Live active coverage bonus: mounted patrols + gate guards + indoor drill soldiers!
    const dutyScore = duties.patrol * 14 + duties.guard * 11 + duties.garrison * 8;
    const drillBonus = Math.min(12, ac.drillsCompleted * 1.2);
    return Math.min(100, Math.round(sec + dutyScore + drillBonus));
  }

  establishArmyCampOnPlot(plotId: string): ArmyCampData | null {
    const plot = this.plots.find((p) => p.id === plotId);
    if (!plot || !this.isPlotEmpty(plot)) return null;
    if (!this.unlimitedResources && this.wood < BUILD_ARMY_CAMP_WOOD_COST) {
      this.onToast({ text: `Need ${BUILD_ARMY_CAMP_WOOD_COST} timber to establish an army camp`, tone: 'warn' });
      return null;
    }
    if (!this.unlimitedResources) this.wood -= BUILD_ARMY_CAMP_WOOD_COST;
    const id = `army-${this.nextArmyCampCounter}`;
    const name = ARMY_CAMP_NAMES[(this.nextArmyCampCounter - 1) % ARMY_CAMP_NAMES.length];
    this.nextArmyCampCounter += 1;
    plot.armyCampId = id;
    const ac: ArmyCampData = {
      id,
      name,
      plotId: plot.id,
      ring: plot.ring,
      angle: plot.angle,
      radius: plot.radius,
      x: plot.x,
      z: plot.z,
      tier: 1,
      upgrades: { barracks: 1, watchtower: 1, armory: 1, hearth: 1, exterior: 1 },
      drillsCompleted: 0,
      guardsInside: 0,
      guardsOutside: 0,
      patrolsActive: 0,
      interiorTemp: 15,
      warmthBand: 'chilly',
      buildProgress: 0.05
    };
    this.armyCamps.push(ac);
    this.recomputeThermalStates();
    this.onToast({ text: `Established ${ac.name}. Assign soldiers for cavalry patrols, gate guard & drills`, tone: 'success' });
    return ac;
  }

  assignSoldierToCamp(campId: string): boolean {
    const ac = this.armyCamps.find((e) => e.id === campId);
    if (!ac || this.getArmyCampAssignedGuards(campId).length >= this.getArmyCampMaxGuards(ac)) return false;
    const cand =
      this.citizenRoster.find((c) => c.role === 'coal_miner') ??
      this.citizenRoster.find((c) => c.role === 'timber_cutter') ??
      this.citizenRoster.find((c) => c.role !== 'soldier');
    if (!cand) return false;
    const counts = this.getArmyCampSoldiersByDuty(campId);
    // Smart auto-assignment order: 1st Patrol, 2nd Gate Guard, 3rd Garrison Drill, 4th Patrol, 5th Guard, 6th Drill
    let duty: ArmyDuty = 'garrison';
    if (counts.patrol <= counts.guard && counts.patrol <= counts.garrison) {
      duty = 'patrol';
    } else if (counts.guard <= counts.garrison) {
      duty = 'guard';
    }
    cand.role = 'soldier';
    cand.workplaceId = campId;
    cand.armyDuty = duty;
    cand.activity =
      duty === 'patrol'
        ? 'Preparing mounted cavalry patrol'
        : duty === 'guard'
        ? 'Marching to gate guard post'
        : 'Reporting to army camp';
    this.onToast({
      text: `${cand.name} assigned to ${ac.name} (${duty === 'patrol' ? 'Mounted patrol' : duty === 'guard' ? 'Gate guard' : 'Garrison drill'})`,
      tone: 'success'
    });
    return true;
  }

  setSoldierDuty(citizenId: number, duty: ArmyDuty): boolean {
    const c = this.citizenRoster.find((r) => r.id === citizenId);
    if (!c || c.role !== 'soldier') return false;
    if (c.armyDuty === duty) return false;
    c.armyDuty = duty;
    c.activity =
      duty === 'patrol'
        ? 'Preparing mounted cavalry patrol'
        : duty === 'guard'
        ? 'Marching to gate guard post'
        : 'Reporting to army camp';
    return true;
  }

  autoBalanceArmyDuties(campId: string): void {
    const guards = this.getArmyCampAssignedGuards(campId);
    const order: ArmyDuty[] = ['patrol', 'guard', 'garrison'];
    guards.forEach((c, idx) => {
      c.armyDuty = order[idx % order.length];
    });
    if (guards.length > 0) {
      this.onToast({ text: 'Balanced soldiers across patrol, gate guard & garrison drills', tone: 'info' });
    }
  }

  unassignSoldierFromCamp(campId: string): boolean {
    const list = this.getArmyCampAssignedGuards(campId);
    if (list.length === 0) return false;
    const c = list[list.length - 1];
    c.role = c.id % 2 === 1 ? 'coal_miner' : 'timber_cutter';
    c.workplaceId = null;
    c.armyDuty = undefined;
    return true;
  }

  canAffordArmyCampUpgrade(ac: ArmyCampData, key: ArmyCampUpgradeKey): boolean {
    if (ac.upgrades[key] >= 3) return false;
    if (this.unlimitedResources) return true;
    const next = ARMY_CAMP_UPGRADES[key].levels[(ac.upgrades[key] + 1) as InteriorLevel];
    return this.wood >= next.woodCost && this.coal >= next.coalCost;
  }

  upgradeArmyCamp(campId: string, key: ArmyCampUpgradeKey): boolean {
    const ac = this.armyCamps.find((e) => e.id === campId);
    if (!ac || !this.canAffordArmyCampUpgrade(ac, key)) return false;
    const nextLvl = (ac.upgrades[key] + 1) as InteriorLevel;
    const cfg = ARMY_CAMP_UPGRADES[key].levels[nextLvl];
    if (!this.unlimitedResources) {
      this.wood -= cfg.woodCost;
      this.coal -= cfg.coalCost;
    }
    ac.upgrades[key] = nextLvl;
    const minLvl = Math.min(...ARMY_CAMP_UPGRADE_ORDER.map((k) => ac.upgrades[k]));
    ac.tier = (minLvl >= 3 ? 3 : minLvl >= 2 ? 2 : 1) as DormTier;
    this.recomputeThermalStates();
    this.onToast({ text: `${ac.name}: upgraded ${ARMY_CAMP_UPGRADES[key].title} to Lv.${nextLvl}`, tone: 'success' });
    return true;
  }

  upgradeAllArmyCamp(campId: string): boolean {
    const ac = this.armyCamps.find((e) => e.id === campId);
    if (!ac) return false;
    const target = Math.min(3, Math.min(...ARMY_CAMP_UPGRADE_ORDER.map((k) => ac.upgrades[k])) + 1) as InteriorLevel;
    let changed = false;
    for (const k of ARMY_CAMP_UPGRADE_ORDER) {
      while (ac.upgrades[k] < target && this.canAffordArmyCampUpgrade(ac, k)) {
        if (this.upgradeArmyCamp(campId, k)) changed = true;
        else break;
      }
    }
    return changed;
  }

  recordArmyDrill(campId: string): void {
    const ac = this.armyCamps.find((e) => e.id === campId);
    if (ac) ac.drillsCompleted += 1;
  }

  // --- PRISON / CITY GUARDHOUSE & DETENTION CELLS ---

  canBuildPrison(): boolean {
    return this.unlimitedResources || this.wood >= BUILD_PRISON_WOOD_COST;
  }

  getPrisonMaxCells(pr: PrisonData): number {
    return PRISON_UPGRADES.cells.levels[pr.upgrades.cells].cellCapacity;
  }

  getPrisonMaxGuards(pr: PrisonData): number {
    return PRISON_UPGRADES.cells.levels[pr.upgrades.cells].guardSlots;
  }

  getPrisonAssignedGuards(prisonId: string): CitizenRecord[] {
    return this.citizenRoster.filter((c) => c.role === 'jailer' && c.workplaceId === prisonId);
  }

  establishPrisonOnPlot(plotId: string): PrisonData | null {
    const plot = this.plots.find((p) => p.id === plotId);
    if (!plot || !this.isPlotEmpty(plot)) return null;
    if (!this.unlimitedResources && this.wood < BUILD_PRISON_WOOD_COST) {
      this.onToast({ text: `Need ${BUILD_PRISON_WOOD_COST} timber to establish a prison`, tone: 'warn' });
      return null;
    }
    if (!this.unlimitedResources) this.wood -= BUILD_PRISON_WOOD_COST;
    const id = `prison-${this.nextPrisonCounter}`;
    const name = PRISON_NAMES[(this.nextPrisonCounter - 1) % PRISON_NAMES.length];
    this.nextPrisonCounter += 1;
    plot.prisonId = id;
    const pr: PrisonData = {
      id,
      name,
      plotId: plot.id,
      ring: plot.ring,
      angle: plot.angle,
      radius: plot.radius,
      x: plot.x,
      z: plot.z,
      tier: 1,
      upgrades: { cells: 1, security: 1, yard: 1, hearth: 1, exterior: 1 },
      prisonersCount: 1, // 1 starter detainee pacing inside barred cell so players see it alive immediately!
      maxPrisoners: 2,
      reformedCount: 0,
      guardsInside: 0,
      interiorTemp: 14,
      warmthBand: 'chilly',
      buildProgress: 0.05
    };
    this.prisons.push(pr);
    this.recomputeThermalStates();
    this.onToast({ text: `Established ${pr.name}. Detain offenders and assign wardens to keep order`, tone: 'success' });
    return pr;
  }

  assignJailerToPrison(prisonId: string): boolean {
    const pr = this.prisons.find((e) => e.id === prisonId);
    if (!pr || this.getPrisonAssignedGuards(prisonId).length >= this.getPrisonMaxGuards(pr)) return false;
    const cand =
      this.citizenRoster.find((c) => c.role === 'coal_miner') ??
      this.citizenRoster.find((c) => c.role === 'timber_cutter') ??
      this.citizenRoster.find((c) => c.role !== 'jailer');
    if (!cand) return false;
    cand.role = 'jailer';
    cand.workplaceId = prisonId;
    cand.activity = 'On guard duty at prison';
    return true;
  }

  unassignJailerFromPrison(prisonId: string): boolean {
    const list = this.getPrisonAssignedGuards(prisonId);
    if (list.length === 0) return false;
    const c = list[list.length - 1];
    c.role = c.id % 2 === 1 ? 'coal_miner' : 'timber_cutter';
    c.workplaceId = null;
    return true;
  }

  detainPrisoner(prisonId: string): boolean {
    const pr = this.prisons.find((e) => e.id === prisonId);
    if (!pr || pr.prisonersCount >= pr.maxPrisoners) return false;
    pr.prisonersCount += 1;
    this.onToast({ text: `Offender detained at ${pr.name} (${pr.prisonersCount}/${pr.maxPrisoners} cells)`, tone: 'info' });
    return true;
  }

  reformPrisoner(prisonId: string): boolean {
    const pr = this.prisons.find((e) => e.id === prisonId);
    if (!pr || pr.prisonersCount <= 0) return false;
    pr.prisonersCount -= 1;
    pr.reformedCount += 1;
    this.onToast({ text: `Prisoner reformed & released from ${pr.name}`, tone: 'success' });
    return true;
  }

  canAffordPrisonUpgrade(pr: PrisonData, key: PrisonUpgradeKey): boolean {
    if (pr.upgrades[key] >= 3) return false;
    if (this.unlimitedResources) return true;
    const next = PRISON_UPGRADES[key].levels[(pr.upgrades[key] + 1) as InteriorLevel];
    return this.wood >= next.woodCost && this.coal >= next.coalCost;
  }

  upgradePrison(prisonId: string, key: PrisonUpgradeKey): boolean {
    const pr = this.prisons.find((e) => e.id === prisonId);
    if (!pr || !this.canAffordPrisonUpgrade(pr, key)) return false;
    const nextLvl = (pr.upgrades[key] + 1) as InteriorLevel;
    const cfg = PRISON_UPGRADES[key].levels[nextLvl];
    if (!this.unlimitedResources) {
      this.wood -= cfg.woodCost;
      this.coal -= cfg.coalCost;
    }
    pr.upgrades[key] = nextLvl;
    pr.maxPrisoners = this.getPrisonMaxCells(pr);
    const minLvl = Math.min(...PRISON_UPGRADE_ORDER.map((k) => pr.upgrades[k]));
    pr.tier = (minLvl >= 3 ? 3 : minLvl >= 2 ? 2 : 1) as DormTier;
    this.recomputeThermalStates();
    this.onToast({ text: `${pr.name}: upgraded ${PRISON_UPGRADES[key].title} to Lv.${nextLvl}`, tone: 'success' });
    return true;
  }

  upgradeAllPrison(prisonId: string): boolean {
    const pr = this.prisons.find((e) => e.id === prisonId);
    if (!pr) return false;
    const target = Math.min(3, Math.min(...PRISON_UPGRADE_ORDER.map((k) => pr.upgrades[k])) + 1) as InteriorLevel;
    let changed = false;
    for (const k of PRISON_UPGRADE_ORDER) {
      while (pr.upgrades[k] < target && this.canAffordPrisonUpgrade(pr, k)) {
        if (this.upgradePrison(prisonId, k)) changed = true;
        else break;
      }
    }
    return changed;
  }

  // --- GRAND GLASS GREENHOUSE / BOTANICAL CROP CONSERVATORY ---

  canBuildGreenhouse(): boolean {
    return this.unlimitedResources || this.wood >= BUILD_GREENHOUSE_WOOD_COST;
  }

  getGreenhouseMaxFarmers(gh: GreenhouseData): number {
    return GREENHOUSE_UPGRADES.beds.levels[gh.upgrades.beds].farmerSlots;
  }

  getGreenhouseCropYield(gh: GreenhouseData): number {
    let yieldAmt = 0;
    for (const k of GREENHOUSE_UPGRADE_ORDER) {
      yieldAmt += GREENHOUSE_UPGRADES[k].levels[gh.upgrades[k]].cropYield;
    }
    return Math.max(3, yieldAmt);
  }

  getGreenhouseAssignedFarmers(ghId: string): CitizenRecord[] {
    return this.citizenRoster.filter((c) => c.role === 'farmer' && c.workplaceId === ghId);
  }

  getTotalStoredCrops(): number {
    return this.greenhouses.reduce((sum, g) => sum + g.storedCrops, 0);
  }

  establishGreenhouseOnPlot(plotId: string): GreenhouseData | null {
    const plot = this.plots.find((p) => p.id === plotId);
    if (!plot || !this.isPlotEmpty(plot)) return null;
    if (!this.unlimitedResources && this.wood < BUILD_GREENHOUSE_WOOD_COST) {
      this.onToast({ text: `Need ${BUILD_GREENHOUSE_WOOD_COST} timber to establish a greenhouse`, tone: 'warn' });
      return null;
    }
    if (!this.unlimitedResources) this.wood -= BUILD_GREENHOUSE_WOOD_COST;
    const id = `greenhouse-${this.nextGreenhouseCounter}`;
    const name = GREENHOUSE_NAMES[(this.nextGreenhouseCounter - 1) % GREENHOUSE_NAMES.length];
    this.nextGreenhouseCounter += 1;
    plot.greenhouseId = id;
    const gh: GreenhouseData = {
      id,
      name,
      plotId: plot.id,
      ring: plot.ring,
      angle: plot.angle,
      radius: plot.radius,
      x: plot.x,
      z: plot.z,
      tier: 1,
      upgrades: { beds: 1, irrigation: 1, lighting: 1, hearth: 1, exterior: 1 },
      storedCrops: 4, // starter harvest crate ready for Cookhouse & Export
      totalHarvested: 4,
      totalUsedByCook: 0,
      totalExported: 0,
      growthProgress: 0.45,
      insideCount: 0,
      interiorTemp: 19,
      warmthBand: 'warm',
      buildProgress: 0.05
    };
    this.greenhouses.push(gh);
    this.recomputeThermalStates();
    this.onToast({
      text: `Established ${gh.name}. Farmers grow crops for Cookhouse stew & Export crates`,
      tone: 'success'
    });
    return gh;
  }

  assignFarmerToGreenhouse(ghId: string): boolean {
    const gh = this.greenhouses.find((e) => e.id === ghId);
    if (!gh || this.getGreenhouseAssignedFarmers(ghId).length >= this.getGreenhouseMaxFarmers(gh)) return false;
    const cand =
      this.citizenRoster.find((c) => c.role === 'coal_miner') ??
      this.citizenRoster.find((c) => c.role === 'timber_cutter') ??
      this.citizenRoster.find((c) => c.role !== 'farmer');
    if (!cand) return false;
    cand.role = 'farmer';
    cand.workplaceId = ghId;
    cand.armyDuty = undefined;
    cand.activity = 'Heading to greenhouse beds';
    return true;
  }

  unassignFarmerFromGreenhouse(ghId: string): boolean {
    const list = this.getGreenhouseAssignedFarmers(ghId);
    if (list.length === 0) return false;
    const c = list[list.length - 1];
    c.role = c.id % 2 === 1 ? 'coal_miner' : 'timber_cutter';
    c.workplaceId = null;
    return true;
  }

  recordGreenhouseHarvest(ghId: string): number {
    const gh = this.greenhouses.find((e) => e.id === ghId);
    if (!gh) return 0;
    const gained = this.getGreenhouseCropYield(gh);
    gh.storedCrops += gained;
    gh.totalHarvested += gained;
    gh.growthProgress = 0.08;
    return gained;
  }

  canAffordGreenhouseUpgrade(gh: GreenhouseData, key: GreenhouseUpgradeKey): boolean {
    if (gh.upgrades[key] >= 3) return false;
    if (this.unlimitedResources) return true;
    const next = GREENHOUSE_UPGRADES[key].levels[(gh.upgrades[key] + 1) as InteriorLevel];
    return this.wood >= next.woodCost && this.coal >= next.coalCost;
  }

  upgradeGreenhouse(ghId: string, key: GreenhouseUpgradeKey): boolean {
    const gh = this.greenhouses.find((e) => e.id === ghId);
    if (!gh || !this.canAffordGreenhouseUpgrade(gh, key)) return false;
    const nextLvl = (gh.upgrades[key] + 1) as InteriorLevel;
    const cfg = GREENHOUSE_UPGRADES[key].levels[nextLvl];
    if (!this.unlimitedResources) {
      this.wood -= cfg.woodCost;
      this.coal -= cfg.coalCost;
    }
    gh.upgrades[key] = nextLvl;
    const minLvl = Math.min(...GREENHOUSE_UPGRADE_ORDER.map((k) => gh.upgrades[k]));
    gh.tier = (minLvl >= 3 ? 3 : minLvl >= 2 ? 2 : 1) as DormTier;
    this.recomputeThermalStates();
    this.onToast({
      text: `${gh.name}: upgraded ${GREENHOUSE_UPGRADES[key].title} to Lv.${nextLvl}`,
      tone: 'success'
    });
    return true;
  }

  upgradeAllGreenhouse(ghId: string): boolean {
    const gh = this.greenhouses.find((e) => e.id === ghId);
    if (!gh) return false;
    const target = Math.min(3, Math.min(...GREENHOUSE_UPGRADE_ORDER.map((k) => gh.upgrades[k])) + 1) as InteriorLevel;
    let changed = false;
    for (const k of GREENHOUSE_UPGRADE_ORDER) {
      while (gh.upgrades[k] < target && this.canAffordGreenhouseUpgrade(gh, k)) {
        if (this.upgradeGreenhouse(ghId, k)) changed = true;
        else break;
      }
    }
    return changed;
  }

  establishHunterLodgeOnPlot(plotId: string): HunterLodgeData | null {
    const plot = this.plots.find((p) => p.id === plotId);
    if (!plot || !this.isPlotEmpty(plot)) return null;
    if (!this.unlimitedResources && this.wood < BUILD_HUNTER_WOOD_COST) {
      this.onToast({
        text: `Need ${BUILD_HUNTER_WOOD_COST} timber to establish a hunter's lodge`,
        tone: 'warn'
      });
      return null;
    }
    if (!this.unlimitedResources) {
      this.wood -= BUILD_HUNTER_WOOD_COST;
    }

    const idx = this.nextHunterCounter++;
    const id = `hunter-${idx}`;
    const name = HUNTER_LODGE_NAMES[(idx - 1) % HUNTER_LODGE_NAMES.length];
    plot.hunterLodgeId = id;

    const lodge: HunterLodgeData = {
      id,
      name,
      plotId: plot.id,
      ring: plot.ring,
      angle: plot.angle,
      radius: plot.radius,
      x: plot.x,
      z: plot.z,
      tier: 1,
      upgrades: {
        butcher: 1,
        storage: 1,
        gear: 1,
        hearth: 1,
        exterior: 1
      },
      storedMeat: 6,
      displayMeat: 4,
      totalExtracted: 0,
      insideCount: 0,
      interiorTemp: 12,
      warmthBand: 'chilly',
      buildProgress: 0.05
    };

    this.hunterLodges.push(lodge);
    this.recomputeThermalStates();
    this.onToast({
      text: `Opened ${lodge.name} with Cold-Storage Room & fresh display counter. Assign staff in the inspector`,
      tone: 'success'
    });
    return lodge;
  }

  /**
   * Restocks the front refrigerated display counter from the Cold-Storage Room!
   * Also called by the Shop Clerk NPC after walking into the Cold Room to grab fresh stock.
   */
  restockShopDisplay(lodgeId: string, amount = 4): number {
    const lodge = this.hunterLodges.find((l) => l.id === lodgeId);
    if (!lodge || lodge.storedMeat <= 0) return 0;
    const roomLeft = Math.max(0, 8 - lodge.displayMeat);
    const moved = Math.min(amount, lodge.storedMeat, roomLeft);
    if (moved > 0) {
      lodge.displayMeat = Math.min(8, lodge.displayMeat + moved);
    }
    return moved;
  }

  /**
   * Simulates gentle customer sales depleting the front display counter so the Shop Clerk
   * regularly walks to the Cold-Storage Room to fetch fresh meat trays.
   */
  tickShopDisplaySales(dt: number): void {
    const phase = this.getSchedulePhase();
    if (phase === 'bedtime') return;
    for (const lodge of this.hunterLodges) {
      if (lodge.displayMeat > 0) {
        lodge.displayMeat = Math.max(0, lodge.displayMeat - dt * 0.14);
      }
    }
  }

  assignHunterToLodge(lodgeId: string): boolean {
    const lodge = this.hunterLodges.find((l) => l.id === lodgeId);
    if (!lodge) return false;
    const assigned = this.getHunterLodgeAssignedWorkers(lodgeId);
    const maxSlots = this.getHunterLodgeMaxWorkers(lodge);
    if (assigned.length >= maxSlots) {
      this.onToast({
        text: `${lodge.name} is at max hunter capacity (${maxSlots}). Upgrade hunting gear for more slots`,
        tone: 'warn'
      });
      return false;
    }

    const candidate =
      this.citizenRoster.find((c) => c.role === 'coal_miner' || c.role === 'timber_cutter') ??
      this.citizenRoster.find((c) => c.role !== 'hunter');
    if (!candidate) {
      this.onToast({
        text: 'All citizens are already assigned to hunting. Build or upgrade dorm beds for more workers',
        tone: 'warn'
      });
      return false;
    }

    candidate.role = 'hunter';
    candidate.workplaceId = lodge.id;
    this.onToast({
      text: `Assigned ${candidate.name} to hunt at ${lodge.name}`,
      tone: 'success'
    });
    return true;
  }

  unassignHunterFromLodge(lodgeId: string): boolean {
    const assigned = this.getHunterLodgeAssignedWorkers(lodgeId);
    if (assigned.length === 0) return false;
    const worker = assigned[assigned.length - 1];
    worker.role = worker.id % 2 === 1 ? 'coal_miner' : 'timber_cutter';
    worker.workplaceId = null;
    this.onToast({
      text: `Reassigned ${worker.name} back to ${worker.role === 'coal_miner' ? 'coal mining' : 'timber cutting'}`,
      tone: 'info'
    });
    return true;
  }

  canAffordHunterUpgrade(lodge: HunterLodgeData, key: HunterUpgradeKey): boolean {
    const cur = lodge.upgrades[key];
    if (cur >= 3) return false;
    if (this.unlimitedResources) return true;
    const nextCfg = HUNTER_UPGRADES[key].levels[(cur + 1) as InteriorLevel];
    return this.wood >= nextCfg.woodCost && this.coal >= nextCfg.coalCost;
  }

  upgradeHunterLodge(lodgeId: string, key: HunterUpgradeKey): boolean {
    const lodge = this.hunterLodges.find((l) => l.id === lodgeId);
    if (!lodge) return false;
    const cur = lodge.upgrades[key];
    if (cur >= 3) return false;

    const nextLvl = (cur + 1) as InteriorLevel;
    const def = HUNTER_UPGRADES[key];
    const nextCfg = def.levels[nextLvl];

    if (
      !this.unlimitedResources &&
      (this.wood < nextCfg.woodCost || this.coal < nextCfg.coalCost)
    ) {
      this.onToast({
        text: `Need ${nextCfg.woodCost} timber${nextCfg.coalCost > 0 ? ` and ${nextCfg.coalCost} coal` : ''} for ${nextCfg.label}`,
        tone: 'warn'
      });
      return false;
    }
    if (!this.unlimitedResources) {
      this.wood -= nextCfg.woodCost;
      this.coal -= nextCfg.coalCost;
    }

    lodge.upgrades[key] = nextLvl;
    lodge.tier = this.computeHunterLodgeTier(lodge);
    lodge.buildProgress = 0.72;
    this.recomputeThermalStates();
    this.onToast({
      text: `${lodge.name}: upgraded ${def.title.toLowerCase()} to ${nextCfg.label}`,
      tone: 'success'
    });
    return true;
  }

  upgradeAllHunterLodge(lodgeId: string): boolean {
    const lodge = this.hunterLodges.find((l) => l.id === lodgeId);
    if (!lodge) return false;
    const targetLvl: InteriorLevel = lodge.tier === 1 ? 2 : 3;
    const toUpgrade = HUNTER_UPGRADE_ORDER.filter((k) => lodge.upgrades[k] < targetLvl);
    if (toUpgrade.length === 0) return false;

    let totalWood = 0;
    let totalCoal = 0;
    for (const k of toUpgrade) {
      const nextCfg = HUNTER_UPGRADES[k].levels[(lodge.upgrades[k] + 1) as InteriorLevel];
      totalWood += nextCfg.woodCost;
      totalCoal += nextCfg.coalCost;
    }
    if (!this.unlimitedResources && (this.wood < totalWood || this.coal < totalCoal)) {
      this.onToast({
        text: `Need ${totalWood} timber and ${totalCoal} coal to upgrade full workshop`,
        tone: 'warn'
      });
      return false;
    }
    if (!this.unlimitedResources) {
      this.wood -= totalWood;
      this.coal -= totalCoal;
    }
    for (const k of toUpgrade) {
      lodge.upgrades[k] = targetLvl;
    }
    lodge.tier = this.computeHunterLodgeTier(lodge);
    lodge.buildProgress = 0.48;
    this.recomputeThermalStates();
    this.onToast({
      text: `${lodge.name} upgraded to Tier ${lodge.tier} workshop`,
      tone: 'success'
    });
    return true;
  }

  recordMeatExtraction(lodgeId: string, hunterId: number): number {
    const lodge = this.hunterLodges.find((l) => l.id === lodgeId);
    if (!lodge) return 0;
    const hunter = this.citizenRoster.find((c) => c.id === hunterId);
    const energyFactor = hunter ? 0.8 + (hunter.energy / 100) * 0.35 : 1;
    const meat = Math.max(3, Math.round(this.getHunterLodgeMeatYield(lodge) * energyFactor));
    // Unlimited meat storage capacity at the hunting lodge!
    lodge.storedMeat += meat;
    lodge.totalExtracted += meat;
    return meat;
  }

  private getAllBuildingObstacles(): Array<{ x: number; z: number; r: number }> {
    const out: Array<{ x: number; z: number; r: number }> = [];
    for (const d of this.dorms) {
      const sp = HOUSE_STYLES[d.houseStyle ?? 'villa'];
      out.push({ x: d.x, z: d.z, r: Math.hypot(sp.width * 0.5, sp.depth * 0.5) + 0.5 });
    }
    for (const l of this.hunterLodges) out.push({ x: l.x, z: l.z, r: 4.5 });
    for (const ch of this.cookhouses) out.push({ x: ch.x, z: ch.z, r: 4.5 });
    for (const sm of this.sawmills) out.push({ x: sm.x, z: sm.z, r: 4.5 });
    for (const cp of this.carpentries) out.push({ x: cp.x, z: cp.z, r: 4.5 });
    for (const eh of this.exportHouses) out.push({ x: eh.x, z: eh.z, r: 4.6 });
    for (const h of this.hospitals) out.push({ x: h.x, z: h.z, r: 5.1 });
    for (const cm of this.coalMines) out.push({ x: cm.x, z: cm.z, r: 4.5 });
    for (const cr of this.coalRefineries) out.push({ x: cr.x, z: cr.z, r: 4.5 });
    for (const ac of this.armyCamps) out.push({ x: ac.x, z: ac.z, r: 4.6 });
    for (const pr of this.prisons) out.push({ x: pr.x, z: pr.z, r: 4.6 });
    for (const gh of this.greenhouses) out.push({ x: gh.x, z: gh.z, r: 4.8 });
    return out;
  }

  private distPointToSegment(px: number, pz: number, x1: number, z1: number, x2: number, z2: number): { dist: number; cx: number; cz: number } {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const lenSq = dx * dx + dz * dz;
    const t = lenSq > 0.0001 ? Math.max(0, Math.min(1, ((px - x1) * dx + (pz - z1) * dz) / lenSq)) : 0;
    const cx = x1 + t * dx;
    const cz = z1 + t * dz;
    return { dist: Math.hypot(px - cx, pz - cz), cx, cz };
  }

  /**
   * Snaps a road endpoint cleanly to existing road nodes/T-junctions, City Center Plaza,
   * or gentle 45°/90° grid angles when drawing from a starting node (Cities: Skylines style!).
   */
  snapRoadPoint(
    x: number,
    z: number,
    fromPt: { x: number; z: number } | null = null
  ): { x: number; z: number; snapped: boolean } {
    for (const rd of this.customRoads) {
      for (const [ex, ez] of [
        [rd.x1, rd.z1],
        [rd.x2, rd.z2]
      ]) {
        if (Math.hypot(x - ex, z - ez) < 2.6) {
          return { x: ex, z: ez, snapped: true };
        }
      }
      // Also snap to mid-segment T-junctions!
      const res = this.distPointToSegment(x, z, rd.x1, rd.z1, rd.x2, rd.z2);
      if (res.dist < 1.9) {
        return { x: res.cx, z: res.cz, snapped: true };
      }
    }
    // Snap cleanly to City Center Plaza perimeter (r = 7.8)
    const r = Math.hypot(x, z);
    if (r > 0.5 && Math.abs(r - 7.8) < 2.0) {
      const s = 7.8 / r;
      return { x: x * s, z: z * s, snapped: true };
    }
    // Gentle 45° / 90° angle assist when drawing a new segment so straight grids are effortless!
    if (fromPt) {
      const dx = x - fromPt.x;
      const dz = z - fromPt.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 3.5) {
        const ang = Math.atan2(dz, dx);
        const step = Math.PI / 4;
        const nearest = Math.round(ang / step) * step;
        if (Math.abs(ang - nearest) < 0.14) {
          return {
            x: fromPt.x + Math.cos(nearest) * dist,
            z: fromPt.z + Math.sin(nearest) * dist,
            snapped: true
          };
        }
      }
    }
    return { x, z, snapped: false };
  }

  /**
   * Real-time pre-detection validator for Cities: Skylines freeform road drawing!
   */
  validateCustomRoad(
    x1: number,
    z1: number,
    x2: number,
    z2: number
  ): { valid: boolean; reason: string; length: number } {
    const length = Math.hypot(x2 - x1, z2 - z1);
    if (length < 4.0) return { valid: false, reason: 'Drag further (min 4m road)', length };
    if (length > 42.0) return { valid: false, reason: 'Road segment too long (max 42m)', length };

    // Sample points along road to verify City Center, Crater Rim & Building clearances
    const samples = Math.max(4, Math.ceil(length / 2.2));
    const buildings = this.getAllBuildingObstacles();
    for (let i = 0; i <= samples; i++) {
      const t = i / samples;
      const sx = x1 + (x2 - x1) * t;
      const sz = z1 + (z2 - z1) * t;
      const r = Math.hypot(sx, sz);
      if (r < 7.6) return { valid: false, reason: 'Blocked by City Center plaza', length };
      if (r > 78.5) return { valid: false, reason: 'Outside crater basin', length };
      for (const b of buildings) {
        if (Math.hypot(sx - b.x, sz - b.z) < b.r + 1.05) {
          return { valid: false, reason: 'Overlaps existing building', length };
        }
      }
    }
    return { valid: true, reason: `Click to build ${Math.round(length)}m 2-lane road`, length };
  }

  addCustomRoad(x1: number, z1: number, x2: number, z2: number): CustomRoadSegment | null {
    const check = this.validateCustomRoad(x1, z1, x2, z2);
    if (!check.valid) {
      this.onToast({ text: check.reason, tone: 'warn' });
      return null;
    }
    const seg: CustomRoadSegment = {
      id: `road-${this.nextRoadCounter++}`,
      x1,
      z1,
      x2,
      z2,
      length: check.length,
      angle: Math.atan2(z2 - z1, x2 - x1)
    };
    this.customRoads.push(seg);
    this.onToast({
      text: `Built ${Math.round(seg.length)}m modern road with sidewalks — you can place houses right along it!`,
      tone: 'success'
    });
    return seg;
  }

  /**
   * Unrestricted freeform placement validator for ANY building or house across the entire basin!
   * Auto-orients toward the nearest user-drawn road (when within 18m) or City Center,
   * with minimal footprint clearance so you can pack districts as freely as you want.
   */
  validateFreeBuildingPlacement(
    x: number,
    z: number,
    width: number,
    depth: number,
    label: string
  ): {
    valid: boolean;
    reason: string;
    rotY: number;
    nearestRoadPt: { x: number; z: number } | null;
  } {
    const clearR = Math.max(width, depth) * 0.44;
    const r = Math.hypot(x, z);

    // Find nearest user-drawn custom road so nearby buildings automatically face the street!
    let bestDist = Infinity;
    let nearestRoadPt: { x: number; z: number } | null = null;
    for (const rd of this.customRoads) {
      const res = this.distPointToSegment(x, z, rd.x1, rd.z1, rd.x2, rd.z2);
      if (res.dist < bestDist) {
        bestDist = res.dist;
        nearestRoadPt = { x: res.cx, z: res.cz };
      }
    }

    const snappedRoad = nearestRoadPt && bestDist <= 18.0 ? nearestRoadPt : null;
    const rotY = snappedRoad
      ? Math.atan2(snappedRoad.x - x, snappedRoad.z - z)
      : Math.atan2(-x, -z);

    if (r < 8.4) return { valid: false, reason: 'Too close to City Center core', rotY, nearestRoadPt: snappedRoad };
    if (r > 78.0) return { valid: false, reason: 'Outside crater rim', rotY, nearestRoadPt: snappedRoad };

    // Only block if directly sitting on top of road asphalt
    for (const rd of this.customRoads) {
      const res = this.distPointToSegment(x, z, rd.x1, rd.z1, rd.x2, rd.z2);
      if (res.dist < 1.85 + depth * 0.42) {
        return { valid: false, reason: 'Overlaps road asphalt', rotY, nearestRoadPt: snappedRoad };
      }
    }

    // Minimal building-to-building overlap check (allows tight urban blocks with zero space restriction!)
    for (const b of this.getAllBuildingObstacles()) {
      if (Math.hypot(x - b.x, z - b.z) < b.r * 0.72 + clearR) {
        return { valid: false, reason: 'Overlaps existing building', rotY, nearestRoadPt: snappedRoad };
      }
    }

    return {
      valid: true,
      reason: `Click to build ${label}`,
      rotY,
      nearestRoadPt: snappedRoad
    };
  }

  validateFreeHousePlacement(
    x: number,
    z: number,
    style: HouseStyle
  ): {
    valid: boolean;
    reason: string;
    rotY: number;
    nearestRoadPt: { x: number; z: number } | null;
  } {
    const spec = HOUSE_STYLES[style];
    return this.validateFreeBuildingPlacement(
      x,
      z,
      spec.width,
      spec.depth,
      `${spec.label} (${spec.subtitle})`
    );
  }

  /**
   * Creates a dynamic freeform plot at (x, z) so ANY building (Shop, Burger King, Hospital,
   * Police, City Bank, Med Store, Export Hub, etc.) can be placed freely along user-drawn roads!
   */
  createDynamicPlotAt(x: number, z: number): RadialPlot {
    const r = Math.hypot(x, z);
    const angle = Math.atan2(z, x);
    const plot: RadialPlot = {
      id: `free-plot-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
      ring: r < 25 ? 'inner' : 'outer',
      angle,
      radius: r,
      x,
      z,
      dormId: null,
      hunterLodgeId: null,
      cookhouseId: null,
      sawmillId: null,
      carpentryId: null,
      exportHouseId: null,
      hospitalId: null,
      coalMineId: null,
      coalRefineryId: null,
      armyCampId: null,
      prisonId: null,
      greenhouseId: null
    };
    this.plots.push(plot);
    return plot;
  }

  establishFreeHouse(x: number, z: number, style: HouseStyle = 'villa'): DormData | null {
    const spec = HOUSE_STYLES[style];
    const check = this.validateFreeHousePlacement(x, z, style);
    if (!check.valid) {
      this.onToast({ text: check.reason, tone: 'warn' });
      return null;
    }
    if (!this.unlimitedResources && this.wood < spec.woodCost) {
      this.onToast({ text: `Need ${spec.woodCost} timber for ${spec.label}`, tone: 'warn' });
      return null;
    }
    if (!this.unlimitedResources) this.wood -= spec.woodCost;

    const idx = this.nextDormCounter++;
    const name = `${DORM_NAMES[(idx - 1) % DORM_NAMES.length]} (${spec.label})`;
    const id = `dorm-${idx}`;
    const r = Math.hypot(x, z);
    const angle = Math.atan2(z, x);

    const dorm: DormData = {
      id,
      name,
      plotId: `free-${id}`,
      ring: r < 25 ? 'inner' : 'outer',
      angle,
      radius: r,
      x,
      z,
      houseStyle: style,
      customRotY: check.rotY,
      tier: 1,
      exterior: { roof: 1, walls: 1, porch: 1, chimney: 1, yard: 1 },
      interior: { bed: 1, stove: 1, insulation: 1, carpet: 1, table: 1, lamp: 1 },
      occupants: 0,
      insideCount: 0,
      sleepingCount: 0,
      interiorTemp: 16,
      warmthBand: 'warm',
      comfortScore: 26,
      buildProgress: 0.05
    };
    this.dorms.push(dorm);
    this.redistributeOccupants();
    this.recomputeThermalStates();
    this.onToast({
      text: `Built ${spec.label} (${spec.baseBeds} beds). Zoom in to inspect the interior!`,
      tone: 'success'
    });
    return dorm;
  }

  establishDormOnPlot(plotId: string, style: HouseStyle = 'villa'): DormData | null {
    const plot = this.plots.find((p) => p.id === plotId);
    if (!plot || !this.isPlotEmpty(plot)) return null;
    const spec = HOUSE_STYLES[style];
    if (!this.unlimitedResources && this.wood < spec.woodCost) {
      this.onToast({
        text: `Need ${spec.woodCost} timber to establish a ${spec.label}`,
        tone: 'warn'
      });
      return null;
    }
    if (!this.unlimitedResources) {
      this.wood -= spec.woodCost;
    }
    const dorm = this.establishDormInternal(plot, true, style);
    this.recomputeThermalStates();
    this.onToast({
      text: `Established ${dorm.name} (${spec.label}). Zoom in to inspect and furnish the interior`,
      tone: 'success'
    });
    return dorm;
  }

  private establishDormInternal(
    plot: RadialPlot,
    animateBuild: boolean,
    style: HouseStyle = 'villa'
  ): DormData {
    const idx = this.nextDormCounter++;
    const name = DORM_NAMES[(idx - 1) % DORM_NAMES.length];
    const id = `dorm-${idx}`;
    plot.dormId = id;

    const dorm: DormData = {
      id,
      name,
      plotId: plot.id,
      ring: plot.ring,
      angle: plot.angle,
      radius: plot.radius,
      x: plot.x,
      z: plot.z,
      houseStyle: style,
      tier: 1,
      exterior: {
        roof: 1,
        walls: 1,
        porch: 1,
        chimney: 1,
        yard: 1
      },
      interior: {
        bed: 1,
        stove: 1,
        insulation: 1,
        carpet: 1,
        table: 1,
        lamp: 1
      },
      occupants: animateBuild ? 0 : 4,
      insideCount: 0,
      sleepingCount: 0,
      interiorTemp: 16,
      warmthBand: 'warm',
      comfortScore: 26,
      buildProgress: animateBuild ? 0.05 : 1
    };

    this.dorms.push(dorm);
    this.redistributeOccupants();
    return dorm;
  }

  canAffordExteriorUpgrade(dorm: DormData, itemKey: ExteriorItemKey): boolean {
    const cur = dorm.exterior[itemKey];
    if (cur >= 3) return false;
    if (this.unlimitedResources) return true;
    const nextCfg = EXTERIOR_ITEMS[itemKey].levels[(cur + 1) as InteriorLevel];
    return this.wood >= nextCfg.woodCost && this.coal >= nextCfg.coalCost;
  }

  upgradeDormExterior(dormId: string, itemKey: ExteriorItemKey): boolean {
    const dorm = this.dorms.find((d) => d.id === dormId);
    if (!dorm) return false;

    const currentLvl = dorm.exterior[itemKey];
    if (currentLvl >= 3) return false;

    const nextLvl = (currentLvl + 1) as InteriorLevel;
    const itemDef = EXTERIOR_ITEMS[itemKey];
    const nextCfg = itemDef.levels[nextLvl];

    if (
      !this.unlimitedResources &&
      (this.wood < nextCfg.woodCost || this.coal < nextCfg.coalCost)
    ) {
      this.onToast({
        text: `Need ${nextCfg.woodCost} timber${nextCfg.coalCost > 0 ? ` and ${nextCfg.coalCost} coal` : ''} for ${nextCfg.label}`,
        tone: 'warn'
      });
      return false;
    }

    if (!this.unlimitedResources) {
      this.wood -= nextCfg.woodCost;
      this.coal -= nextCfg.coalCost;
    }
    dorm.exterior[itemKey] = nextLvl;
    dorm.tier = this.computeDormExteriorTier(dorm);
    dorm.buildProgress = 0.72; // crisp visual upgrade pop
    this.recomputeThermalStates();
    this.onToast({
      text: `${dorm.name}: upgraded ${itemDef.title.toLowerCase()} to ${nextCfg.label} (Lv.${nextLvl})`,
      tone: 'success'
    });
    return true;
  }

  upgradeDorm(dormId: string): boolean {
    // Upgrades all exterior parts below the next tier together!
    const dorm = this.dorms.find((d) => d.id === dormId);
    if (!dorm) return false;

    const targetLvl: InteriorLevel = dorm.tier === 1 ? 2 : 3;
    const toUpgrade = EXTERIOR_ITEM_ORDER.filter((k) => dorm.exterior[k] < targetLvl);
    if (toUpgrade.length === 0) return false;

    let totalWood = 0;
    let totalCoal = 0;
    for (const k of toUpgrade) {
      const nextCfg = EXTERIOR_ITEMS[k].levels[(dorm.exterior[k] + 1) as InteriorLevel];
      totalWood += nextCfg.woodCost;
      totalCoal += nextCfg.coalCost;
    }

    if (!this.unlimitedResources && (this.wood < totalWood || this.coal < totalCoal)) {
      this.onToast({
        text: `Need ${totalWood} timber and ${totalCoal} coal to upgrade full exterior`,
        tone: 'warn'
      });
      return false;
    }

    if (!this.unlimitedResources) {
      this.wood -= totalWood;
      this.coal -= totalCoal;
    }
    for (const k of toUpgrade) {
      dorm.exterior[k] = targetLvl;
    }
    dorm.tier = this.computeDormExteriorTier(dorm);
    dorm.buildProgress = 0.45;
    this.recomputeThermalStates();
    this.onToast({
      text: `${dorm.name} exterior upgraded to ${DORM_TIERS[dorm.tier].name} (Tier ${dorm.tier})`,
      tone: 'success'
    });
    return true;
  }

  canAffordInteriorUpgrade(dorm: DormData, itemKey: InteriorItemKey): boolean {
    const cur = dorm.interior[itemKey];
    if (cur >= 3) return false;
    if (this.unlimitedResources) return true;
    const nextCfg = INTERIOR_ITEMS[itemKey].levels[(cur + 1) as InteriorLevel];
    return this.wood >= nextCfg.woodCost && this.coal >= nextCfg.coalCost;
  }

  getRoomAdvice(dorm: DormData): RoomAdvice {
    const upgradable = INTERIOR_ITEM_ORDER.filter((k) => dorm.interior[k] < 3);
    if (upgradable.length === 0) {
      return {
        itemKey: null,
        urgent: false,
        message: 'All six interior systems are at Lv.3 for peak comfort and warmth'
      };
    }

    if (dorm.interiorTemp < 14) {
      const heatPriority: InteriorItemKey[] = ['stove', 'insulation', 'carpet', 'lamp'];
      const bestHeat = heatPriority.find((k) => dorm.interior[k] < 3);
      if (bestHeat) {
        const nextLvl = (dorm.interior[bestHeat] + 1) as InteriorLevel;
        const nextCfg = INTERIOR_ITEMS[bestHeat].levels[nextLvl];
        const gain =
          nextCfg.warmthBonus - INTERIOR_ITEMS[bestHeat].levels[dorm.interior[bestHeat]].warmthBonus;
        return {
          itemKey: bestHeat,
          urgent: dorm.interiorTemp < 4,
          message: `Room is ${dorm.warmthBand}. Upgrade ${INTERIOR_ITEMS[bestHeat].title.toLowerCase()} to ${nextCfg.label} (+${gain}°C) to clear frost`
        };
      }
    }

    if (dorm.occupants >= this.getDormCapacity(dorm) && dorm.interior.bed < 3) {
      const nextBed = INTERIOR_ITEMS.bed.levels[(dorm.interior.bed + 1) as InteriorLevel];
      return {
        itemKey: 'bed',
        urgent: false,
        message: `All ${this.getDormCapacity(dorm)} beds filled. Upgrade sleeping beds to ${nextBed.label} for +2 beds`
      };
    }

    const lowest = upgradable.reduce((a, b) => (dorm.interior[a] <= dorm.interior[b] ? a : b));
    const nextCfg = INTERIOR_ITEMS[lowest].levels[(dorm.interior[lowest] + 1) as InteriorLevel];
    return {
      itemKey: lowest,
      urgent: false,
      message: `Recommended upgrade: ${INTERIOR_ITEMS[lowest].title.toLowerCase()} to ${nextCfg.label}`
    };
  }

  upgradeDormInterior(dormId: string, itemKey: InteriorItemKey): boolean {
    const dorm = this.dorms.find((d) => d.id === dormId);
    if (!dorm) return false;

    const currentLvl = dorm.interior[itemKey];
    if (currentLvl >= 3) return false;

    const nextLvl = (currentLvl + 1) as InteriorLevel;
    const itemDef = INTERIOR_ITEMS[itemKey];
    const nextCfg = itemDef.levels[nextLvl];

    if (!this.unlimitedResources && (this.wood < nextCfg.woodCost || this.coal < nextCfg.coalCost)) {
      this.onToast({
        text: `Need ${nextCfg.woodCost} timber${nextCfg.coalCost > 0 ? ` and ${nextCfg.coalCost} coal` : ''} for ${nextCfg.label}`,
        tone: 'warn'
      });
      return false;
    }

    if (!this.unlimitedResources) {
      this.wood -= nextCfg.woodCost;
      this.coal -= nextCfg.coalCost;
    }
    dorm.interior[itemKey] = nextLvl;
    this.recomputeThermalStates();
    this.onToast({
      text: `${dorm.name}: upgraded ${itemDef.title.toLowerCase()} to ${nextCfg.label} (Lv.${nextLvl})`,
      tone: 'success'
    });
    return true;
  }

  gatherManual(kind: 'both' | 'coal' | 'wood'): void {
    if (kind === 'coal') {
      this.coal += 18;
      this.onToast({ text: 'Harvested +18 coal from crater seam', tone: 'success' });
    } else if (kind === 'wood') {
      this.wood += 16;
      this.onToast({ text: 'Harvested +16 timber from perimeter pines', tone: 'success' });
    } else {
      this.coal += 12;
      this.wood += 10;
      this.onToast({ text: 'Supply party returned with +12 coal and +10 timber', tone: 'success' });
    }
  }

  cycleWeather(): void {
    const order: WeatherType[] = ['calm', 'snowfall', 'blizzard'];
    const next = order[(order.indexOf(this.weather) + 1) % order.length];
    this.weather = next;
    this.weatherCountdown = next === 'blizzard' ? 42 : 75;
    this.recomputeThermalStates();
    this.onToast({
      text:
        next === 'blizzard'
          ? 'Whiteout blizzard sweeping the crater. Boost the furnace or upgrade stoves'
          : next === 'snowfall'
          ? 'Steady snowfall across the outpost'
          : 'Skies clearing over the crater',
      tone: next === 'blizzard' ? 'warn' : 'info'
    });
  }

  advanceTimePhase(): void {
    // Jump cleanly across Dawn (05:30) -> Morning Work (07:00) -> Lunch (12:05) -> Afternoon Work (13:35) -> Dinner (19:05) -> Bedtime (21:45)
    const phases = [5.5, 7.0, 12.08, 13.58, 19.08, 21.75];
    const next = phases.find((p) => p > this.timeOfDay + 0.3) ?? phases[0];
    if (next < this.timeOfDay) this.day += 1;
    this.timeOfDay = next;
    this.checkScheduleTransition();
    this.recomputeThermalStates();
  }

  private checkScheduleTransition(): void {
    const phase = this.getSchedulePhase();
    if (phase === this.lastPhase) return;
    this.lastPhase = phase;
    if (phase === 'morning') {
      this.onToast({
        text: '05:30 Dawn — Citizens are waking up for the long morning shift',
        tone: 'info'
      });
    } else if (phase === 'lunch') {
      this.onToast({
        text:
          this.cookhouses.length > 0
            ? '12:00 Lunchtime — All citizens from every department are heading to the cookhouse'
            : '12:00 Lunchtime — Build a cookhouse (C) so citizens can gather to eat',
        tone: 'info'
      });
    } else if (phase === 'afternoon_work') {
      this.onToast({
        text: '13:30 Afternoon shift — Citizens are returning to work until 19:00',
        tone: 'info'
      });
    } else if (phase === 'dinner') {
      this.onToast({
        text:
          this.cookhouses.length > 0
            ? '19:00 Dinnertime — All villagers are gathering in the dining hall for dinner'
            : '19:00 Dinnertime — Build a cookhouse (C) to cook meat and serve dinner',
        tone: 'info'
      });
    } else if (phase === 'evening') {
      this.onToast({
        text: '20:30 Evening — Citizens are walking home from dinner to relax',
        tone: 'info'
      });
    } else if (phase === 'bedtime') {
      this.onToast({
        text: '21:30 Bedtime — Citizens are turning in to sleep in their dorm beds',
        tone: 'info'
      });
    }
  }

  private syncCitizenRoster(): void {
    while (this.citizenRoster.length < this.citizens) {
      const id = this.nextCitizenId++;
      const name = CITIZEN_NAMES[(id - 1) % CITIZEN_NAMES.length];
      const role: CitizenRole = id % 2 === 1 ? 'coal_miner' : 'timber_cutter';
      this.citizenRoster.push({
        id,
        name,
        role,
        dormId: this.dorms[0]?.id ?? 'dorm-1',
        workplaceId: null,
        slotIndex: 0,
        money: 45,
        bankBalance: 0,
        bankAccountNumber: null,
        warmth: 86,
        hunger: 82,
        energy: 88,
        health: 100,
        healthState: 'healthy',
        activity: 'Heading to work',
        isInside: false,
        isSleeping: false
      });
    }

    let idx = 0;
    for (const d of this.dorms) {
      const cap = this.getDormCapacity(d);
      let assigned = 0;
      while (assigned < cap && idx < this.citizenRoster.length) {
        this.citizenRoster[idx].dormId = d.id;
        this.citizenRoster[idx].slotIndex = assigned;
        assigned += 1;
        idx += 1;
      }
      d.occupants = assigned;
    }
  }

  private redistributeOccupants(): void {
    this.syncCitizenRoster();
  }

  /**
   * Opens a numbered City Bank account automatically when a citizen is assigned a job
   * (and a City Bank has been established).
   */
  ensureBankAccountForCitizen(c: CitizenRecord): boolean {
    if (this.carpentries.length === 0 || c.bankAccountNumber || !c.workplaceId) return false;
    c.bankAccountNumber = `FH-${1000 + c.id}`;
    c.bankBalance += 25;
    this.carpentries[0].craftedGoods += 1; // Visual gold bar & account counter in City Bank
    return true;
  }

  getTotalBankAccounts(): number {
    return this.citizenRoster.filter((c) => c.bankAccountNumber !== null).length;
  }

  getTotalBankDeposits(): number {
    return Math.round(this.citizenRoster.reduce((sum, c) => sum + c.bankBalance, 0));
  }

  chargeCitizen(c: CitizenRecord, amount: number): boolean {
    if (c.money + c.bankBalance < amount) return false;
    const fromWallet = Math.min(c.money, amount);
    c.money -= fromWallet;
    const rem = amount - fromWallet;
    if (rem > 0) c.bankBalance = Math.max(0, c.bankBalance - rem);
    this.gold += Math.round(amount * 0.25); // City sales tax revenue
    return true;
  }

  purchaseMedicineForCitizen(citizenId: number): boolean {
    const c = this.citizenRoster.find((x) => x.id === citizenId);
    const store = this.sawmills.find((s) => s.storedWood > 0);
    if (!c || !store) return false;
    if (!this.chargeCitizen(c, 18)) return false;
    store.storedWood = Math.max(0, store.storedWood - 1);
    c.health = Math.min(100, c.health + 28);
    if (c.health >= 72) c.healthState = 'healthy';
    return true;
  }

  private updateCitizenNeeds(dt: number): void {
    const ambient = this.getAmbientTemp();
    const dormMap = new Map(this.dorms.map((d) => [d.id, d]));

    for (const c of this.citizenRoster) {
      // Automatically open a City Bank account whenever a citizen holds a workplace job & a Bank exists!
      if (this.carpentries.length > 0 && c.workplaceId && !c.bankAccountNumber) {
        this.ensureBankAccountForCitizen(c);
      }

      // Earn occupation-based salary continuously while awake & on duty (deposited into Bank Account if open!)
      if (!c.isSleeping) {
        const dailyWage = OCCUPATION_SALARIES[c.role] ?? 50;
        const wageTick = (dailyWage / 180) * dt;
        if (c.bankAccountNumber) {
          c.bankBalance += wageTick;
        } else {
          c.money += wageTick;
        }
      }

      // Sick citizens can automatically buy medicine from the Medical Store to speed up healing!
      if (c.healthState === 'sick' && this.sawmills.some((s) => s.storedWood > 0) && c.health < 65) {
        if (Math.random() < dt * 0.12) {
          this.purchaseMedicineForCitizen(c.id);
        }
      }

      const dorm = dormMap.get(c.dormId);

      if (c.isInside) {
        const extRecoveryBoost = dorm ? 1 + (this.getDormExteriorScore(dorm) / 100) * 0.5 : 1.15;
        const indoorTemp = dorm ? dorm.interiorTemp : 14;
        if (indoorTemp >= 12) {
          c.warmth = Math.min(100, c.warmth + dt * 5.2 * extRecoveryBoost);
        } else if (indoorTemp >= 0) {
          c.warmth = Math.min(86, c.warmth + dt * 1.8 * extRecoveryBoost);
        } else {
          c.warmth = Math.max(18, c.warmth - dt * 1.2);
        }
      } else {
        // Hunters & outdoor workers wear heavy Arctic parkas so they can complete work shifts cleanly!
        const roleColdMult =
          c.role === 'hunter' ? 0.35 : c.role === 'sawyer' ? 0.5 : 0.65;
        const coldDrain =
          (this.weather === 'blizzard' ? 2.4 : ambient < -28 ? 1.15 : 0.62) * roleColdMult;
        if (c.activity === 'Warming at furnace' && this.furnaceLevel > 0) {
          c.warmth = Math.min(100, c.warmth + dt * 11.5);
        } else {
          c.warmth = Math.max(24, c.warmth - dt * coldDrain);
        }
      }

      if (c.isSleeping && dorm) {
        const bedMult = 1 + (dorm.interior.bed - 1) * 0.35 + (dorm.comfortScore / 100) * 0.3;
        c.energy = Math.min(100, c.energy + dt * 4.2 * bedMult);
      } else if (c.isInside) {
        c.energy = Math.min(100, c.energy + dt * 1.3);
      } else {
        c.energy = Math.max(10, c.energy - dt * 0.72);
      }

      // Hunger drains steadily over the day (restored by eating cooked meals at Lunch & Dinner!)
      const hungerDrain = c.isSleeping ? 0.28 : 0.65;
      c.hunger = Math.max(8, c.hunger - dt * hungerDrain);

      if (c.warmth < 22 || c.hunger < 18) {
        c.health = Math.max(15, c.health - dt * 2.0);
      } else if (c.isInside && dorm && dorm.interiorTemp >= 10) {
        c.health = Math.min(100, c.health + dt * 3.0);
      } else if (c.warmth > 55 && c.hunger > 40) {
        c.health = Math.min(100, c.health + dt * 0.9);
      }

      const nextState: CitizenHealthState =
        c.health < 55 ? 'sick' : c.warmth < 38 ? 'chilled' : 'healthy';
      c.healthState = nextState;
    }
  }

  recomputeThermalStates(): void {
    const ambient = this.getAmbientTemp();
    for (const d of this.dorms) {
      const furnaceHeat = this.getFurnaceHeatAtRadius(d.radius);
      const extHeat = this.getDormExteriorWarmthBonus(d);
      const interiorHeat = this.getDormInteriorWarmthBonus(d);
      d.interiorTemp = Math.round(ambient + furnaceHeat + extHeat + interiorHeat);
      d.warmthBand = this.classifyTemp(d.interiorTemp);
      d.comfortScore = this.getDormComfortScore(d);
    }
    for (const l of this.hunterLodges) {
      const furnaceHeat = this.getFurnaceHeatAtRadius(l.radius);
      let wsHeat = 0;
      for (const k of HUNTER_UPGRADE_ORDER) {
        wsHeat += HUNTER_UPGRADES[k].levels[l.upgrades[k]].warmthBonus;
      }
      l.interiorTemp = Math.round(ambient + furnaceHeat + wsHeat);
      l.warmthBand = this.classifyTemp(l.interiorTemp);
    }
    for (const ch of this.cookhouses) {
      const furnaceHeat = this.getFurnaceHeatAtRadius(ch.radius);
      let chHeat = 0;
      for (const k of COOKHOUSE_UPGRADE_ORDER) {
        chHeat += COOKHOUSE_UPGRADES[k].levels[ch.upgrades[k]].warmthBonus;
      }
      ch.interiorTemp = Math.round(ambient + furnaceHeat + chHeat);
      ch.warmthBand = this.classifyTemp(ch.interiorTemp);
    }
    for (const sm of this.sawmills) {
      const furnaceHeat = this.getFurnaceHeatAtRadius(sm.radius);
      let smHeat = 0;
      for (const k of SAWMILL_UPGRADE_ORDER) {
        smHeat += SAWMILL_UPGRADES[k].levels[sm.upgrades[k]].warmthBonus;
      }
      sm.interiorTemp = Math.round(ambient + furnaceHeat + smHeat);
      sm.warmthBand = this.classifyTemp(sm.interiorTemp);
    }
    for (const cp of this.carpentries) {
      const furnaceHeat = this.getFurnaceHeatAtRadius(cp.radius);
      let cpHeat = 0;
      for (const k of CARPENTRY_UPGRADE_ORDER) {
        cpHeat += CARPENTRY_UPGRADES[k].levels[cp.upgrades[k]].warmthBonus;
      }
      cp.interiorTemp = Math.round(ambient + furnaceHeat + cpHeat);
      cp.warmthBand = this.classifyTemp(cp.interiorTemp);
    }
    for (const eh of this.exportHouses) {
      const furnaceHeat = this.getFurnaceHeatAtRadius(eh.radius);
      let ehHeat = 0;
      for (const k of EXPORT_UPGRADE_ORDER) {
        ehHeat += EXPORT_UPGRADES[k].levels[eh.upgrades[k]].warmthBonus;
      }
      eh.interiorTemp = Math.round(ambient + furnaceHeat + ehHeat);
      eh.warmthBand = this.classifyTemp(eh.interiorTemp);
    }
    for (const h of this.hospitals) {
      const furnaceHeat = this.getFurnaceHeatAtRadius(h.radius);
      let hHeat = 0;
      for (const k of HOSPITAL_UPGRADE_ORDER) {
        hHeat += HOSPITAL_UPGRADES[k].levels[h.upgrades[k]].warmthBonus;
      }
      h.interiorTemp = Math.round(ambient + furnaceHeat + hHeat);
      h.warmthBand = this.classifyTemp(h.interiorTemp);
    }
    for (const cm of this.coalMines) {
      const furnaceHeat = this.getFurnaceHeatAtRadius(cm.radius);
      let cHeat = 0;
      for (const k of COAL_MINE_UPGRADE_ORDER) {
        cHeat += COAL_MINE_UPGRADES[k].levels[cm.upgrades[k]].warmthBonus;
      }
      cm.interiorTemp = Math.round(ambient + furnaceHeat + cHeat);
      cm.warmthBand = this.classifyTemp(cm.interiorTemp);
    }
    for (const cr of this.coalRefineries) {
      const furnaceHeat = this.getFurnaceHeatAtRadius(cr.radius);
      let rHeat = 0;
      for (const k of COAL_REFINERY_UPGRADE_ORDER) {
        rHeat += COAL_REFINERY_UPGRADES[k].levels[cr.upgrades[k]].warmthBonus;
      }
      cr.interiorTemp = Math.round(ambient + furnaceHeat + rHeat);
      cr.warmthBand = this.classifyTemp(cr.interiorTemp);
    }
    for (const ac of this.armyCamps) {
      const furnaceHeat = this.getFurnaceHeatAtRadius(ac.radius);
      let aHeat = 0;
      for (const k of ARMY_CAMP_UPGRADE_ORDER) {
        aHeat += ARMY_CAMP_UPGRADES[k].levels[ac.upgrades[k]].warmthBonus;
      }
      ac.interiorTemp = Math.round(ambient + furnaceHeat + aHeat);
      ac.warmthBand = this.classifyTemp(ac.interiorTemp);
    }
    for (const pr of this.prisons) {
      const furnaceHeat = this.getFurnaceHeatAtRadius(pr.radius);
      let pHeat = 0;
      for (const k of PRISON_UPGRADE_ORDER) {
        pHeat += PRISON_UPGRADES[k].levels[pr.upgrades[k]].warmthBonus;
      }
      pr.interiorTemp = Math.round(ambient + furnaceHeat + pHeat);
      pr.warmthBand = this.classifyTemp(pr.interiorTemp);
    }
    for (const gh of this.greenhouses) {
      const furnaceHeat = this.getFurnaceHeatAtRadius(gh.radius);
      let gHeat = 6; // solar glasshouse passive warmth gain!
      for (const k of GREENHOUSE_UPGRADE_ORDER) {
        gHeat += GREENHOUSE_UPGRADES[k].levels[gh.upgrades[k]].warmthBonus;
      }
      gh.interiorTemp = Math.round(ambient + furnaceHeat + gHeat);
      gh.warmthBand = this.classifyTemp(gh.interiorTemp);
    }
  }

  update(rawDt: number): void {
    for (const d of this.dorms) {
      if (d.buildProgress < 1) {
        d.buildProgress = Math.min(1, d.buildProgress + rawDt * 1.45);
      }
    }
    for (const l of this.hunterLodges) {
      if (l.buildProgress < 1) {
        l.buildProgress = Math.min(1, l.buildProgress + rawDt * 1.45);
      }
    }
    for (const ch of this.cookhouses) {
      if (ch.buildProgress < 1) {
        ch.buildProgress = Math.min(1, ch.buildProgress + rawDt * 1.45);
      }
    }
    for (const sm of this.sawmills) {
      if (sm.buildProgress < 1) {
        sm.buildProgress = Math.min(1, sm.buildProgress + rawDt * 1.45);
      }
    }
    for (const cp of this.carpentries) {
      if (cp.buildProgress < 1) {
        cp.buildProgress = Math.min(1, cp.buildProgress + rawDt * 1.45);
      }
    }
    for (const eh of this.exportHouses) {
      if (eh.buildProgress < 1) {
        eh.buildProgress = Math.min(1, eh.buildProgress + rawDt * 1.45);
      }
    }
    for (const h of this.hospitals) {
      if (h.buildProgress < 1) {
        h.buildProgress = Math.min(1, h.buildProgress + rawDt * 1.35);
      }
    }
    for (const cm of this.coalMines) {
      if (cm.buildProgress < 1) {
        cm.buildProgress = Math.min(1, cm.buildProgress + rawDt * 1.4);
      }
    }
    for (const cr of this.coalRefineries) {
      if (cr.buildProgress < 1) {
        cr.buildProgress = Math.min(1, cr.buildProgress + rawDt * 1.35);
      }
    }
    for (const ac of this.armyCamps) {
      if (ac.buildProgress < 1) {
        ac.buildProgress = Math.min(1, ac.buildProgress + rawDt * 1.4);
      }
    }
    for (const pr of this.prisons) {
      if (pr.buildProgress < 1) {
        pr.buildProgress = Math.min(1, pr.buildProgress + rawDt * 1.4);
      }
    }
    for (const gh of this.greenhouses) {
      if (gh.buildProgress < 1) {
        gh.buildProgress = Math.min(1, gh.buildProgress + rawDt * 1.35);
      }
      const gSpeed = gh.insideCount > 0 ? 0.085 : 0.018;
      if (!this.paused) {
        gh.growthProgress = Math.min(
          1,
          gh.growthProgress + rawDt * this.speedMultiplier * gSpeed * (0.85 + gh.upgrades.irrigation * 0.2)
        );
      }
    }

    if (this.paused) return;
    const dt = rawDt * this.speedMultiplier;

    // 1. Advance Day/Night clock (24 game hours ~ 260 real seconds at 1x -> spacious 11.5h workday + meals!)
    this.timeOfDay += dt * 0.092;
    if (this.timeOfDay >= 24) {
      this.timeOfDay -= 24;
      this.day += 1;
      this.onToast({ text: `Day ${this.day} dawns over Frosthaven.`, tone: 'info' });
    }
    this.checkScheduleTransition();

    this.weatherCountdown -= dt;
    if (this.weatherCountdown <= 0) {
      this.cycleWeather();
    }

    if (this.unlimitedResources) {
      this.coal = 9999;
      this.wood = 9999;
    } else {
      const coalBurn = (FURNACE_LEVELS[this.furnaceLevel].coalPerMinute / 60) * dt;
      this.coal = Math.max(0, this.coal - coalBurn);

      if (this.coal <= 0.05 && this.furnaceLevel > 0) {
        this.coal = 0;
        this.furnaceLevel = 0;
        this.onToast({
          text: 'Coal depleted — Central furnace shut down. Gather coal to restart',
          tone: 'warn'
        });
      }
    }

    this.updateCitizenNeeds(dt);

    // Strictly enforce citizen count <= total physical beds across all Dorms
    const cap = this.getTotalCapacity();
    if (this.citizens < cap) {
      this.arrivalTimer += dt;
      if (this.arrivalTimer >= 3.6) {
        this.arrivalTimer = 0;
        this.citizens += 1;
        this.redistributeOccupants();
        const newcomer = this.citizenRoster[this.citizenRoster.length - 1];
        const home = this.dorms.find((d) => d.id === newcomer?.dormId);
        this.onToast({
          text: `${newcomer?.name ?? 'A survivor'} arrived for an open bed in ${home?.name ?? 'shelter'} (${this.citizens}/${cap} beds)`,
          tone: 'success'
        });
      }
    }

    this.thermalAccum += rawDt;
    if (this.thermalAccum >= 0.4) {
      this.thermalAccum = 0;
      this.recomputeThermalStates();
    }
  }
}
