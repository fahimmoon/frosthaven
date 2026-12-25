export type WeatherType = 'calm' | 'snowfall' | 'blizzard';

export type SchedulePhase =
  | 'bedtime'
  | 'morning'
  | 'morning_work'
  | 'lunch'
  | 'afternoon_work'
  | 'dinner'
  | 'evening';

export type CitizenRole =
  | 'coal_miner'
  | 'timber_cutter'
  | 'hunter'
  | 'cook'
  | 'sawyer'
  | 'carpenter'
  | 'exporter'
  | 'doctor'
  | 'coal_factory_worker'
  | 'coal_refiner'
  | 'soldier'
  | 'jailer'
  | 'farmer';

export const OCCUPATION_SALARIES: Record<CitizenRole, number> = {
  doctor: 140,
  carpenter: 120, // City Banker
  soldier: 115, // Police Officer
  sawyer: 105, // Medical Store Pharmacist
  jailer: 95,
  exporter: 90,
  coal_refiner: 88,
  coal_factory_worker: 85,
  farmer: 80,
  cook: 75, // Burger King Crew
  hunter: 70, // Market Shop Staff
  coal_miner: 50,
  timber_cutter: 50
};

export type CitizenHealthState = 'healthy' | 'chilled' | 'sick';

export type ArmyDuty = 'patrol' | 'guard' | 'garrison';

export interface CitizenRecord {
  id: number;
  name: string;
  role: CitizenRole;
  dormId: string;
  workplaceId: string | null; // Workplace id
  slotIndex: number;
  armyDuty?: ArmyDuty; // Only used when role === 'soldier'
  workShift?: 'day' | 'night'; // Used for 24/7 Burger King, Hospital ER & Medical Store shifts
  money: number; // Cash in wallet ($)
  bankBalance: number; // Savings in City Bank account ($)
  bankAccountNumber: string | null; // Opened automatically at City Bank when assigned a job (e.g. FH-1001)
  warmth: number; // 0..100
  hunger: number; // 0..100 (100 = full, 0 = starving)
  energy: number; // 0..100
  health: number; // 0..100
  healthState: CitizenHealthState;
  activity: string;
  isInside: boolean;
  isSleeping: boolean;
}

export type FurnaceLevel = 0 | 1 | 2 | 3;

export type DormTier = 1 | 2 | 3;

export type InteriorItemKey = 'bed' | 'stove' | 'insulation' | 'carpet' | 'table' | 'lamp';

export type ExteriorItemKey = 'roof' | 'walls' | 'porch' | 'chimney' | 'yard';

export type InteriorLevel = 1 | 2 | 3;

export type WarmthBand = 'warm' | 'chilly' | 'cold' | 'freezing';

export interface DormInteriorState {
  bed: InteriorLevel;
  stove: InteriorLevel;
  insulation: InteriorLevel;
  carpet: InteriorLevel;
  table: InteriorLevel;
  lamp: InteriorLevel;
}

export interface DormExteriorState {
  roof: InteriorLevel;
  walls: InteriorLevel;
  porch: InteriorLevel;
  chimney: InteriorLevel;
  yard: InteriorLevel;
}

export interface ExteriorLevelConfig {
  level: InteriorLevel;
  label: string;
  woodCost: number;
  coalCost: number;
  warmthBonus: number;
  capacityBonus: number;
  meltBonus: number; // extra snow-melt radius meters
}

export interface ExteriorItemDefinition {
  key: ExteriorItemKey;
  title: string;
  levels: Record<InteriorLevel, ExteriorLevelConfig>;
}

export const EXTERIOR_ITEMS: Record<ExteriorItemKey, ExteriorItemDefinition> = {
  roof: {
    key: 'roof',
    title: 'Roof & storm armor',
    levels: {
      1: {
        level: 1,
        label: 'Slate gable roof',
        woodCost: 0,
        coalCost: 0,
        warmthBonus: 2,
        capacityBonus: 0,
        meltBonus: 0
      },
      2: {
        level: 2,
        label: 'Iron-braced storm roof',
        woodCost: 16,
        coalCost: 6,
        warmthBonus: 6,
        capacityBonus: 0,
        meltBonus: 0.3
      },
      3: {
        level: 3,
        label: 'Attic dormer & brass cupola',
        woodCost: 26,
        coalCost: 14,
        warmthBonus: 12,
        capacityBonus: 0,
        meltBonus: 0.8
      }
    }
  },
  walls: {
    key: 'walls',
    title: 'Exterior walls',
    levels: {
      1: {
        level: 1,
        label: 'Weathered timber planks',
        woodCost: 0,
        coalCost: 0,
        warmthBonus: 2,
        capacityBonus: 0,
        meltBonus: 0
      },
      2: {
        level: 2,
        label: 'Iron straps & copper pipes',
        woodCost: 18,
        coalCost: 8,
        warmthBonus: 7,
        capacityBonus: 0,
        meltBonus: 0.4
      },
      3: {
        level: 3,
        label: 'Stone-buttressed lodge walls',
        woodCost: 28,
        coalCost: 16,
        warmthBonus: 14,
        capacityBonus: 0,
        meltBonus: 0.7
      }
    }
  },
  porch: {
    key: 'porch',
    title: 'Porch & terrace',
    levels: {
      1: {
        level: 1,
        label: 'Timber storm porch',
        woodCost: 0,
        coalCost: 0,
        warmthBonus: 1,
        capacityBonus: 0,
        meltBonus: 0
      },
      2: {
        level: 2,
        label: 'Cobblestone forecourt',
        woodCost: 14,
        coalCost: 4,
        warmthBonus: 4,
        capacityBonus: 0,
        meltBonus: 1.2
      },
      3: {
        level: 3,
        label: 'Heated grand stone terrace',
        woodCost: 22,
        coalCost: 10,
        warmthBonus: 8,
        capacityBonus: 0,
        meltBonus: 2.4
      }
    }
  },
  chimney: {
    key: 'chimney',
    title: 'Chimney stack',
    levels: {
      1: {
        level: 1,
        label: 'Iron stovepipe',
        woodCost: 0,
        coalCost: 0,
        warmthBonus: 2,
        capacityBonus: 0,
        meltBonus: 0
      },
      2: {
        level: 2,
        label: 'Masonry stone chimney',
        woodCost: 15,
        coalCost: 8,
        warmthBonus: 6,
        capacityBonus: 0,
        meltBonus: 0.4
      },
      3: {
        level: 3,
        label: 'Brass heat stack & coal bin',
        woodCost: 24,
        coalCost: 14,
        warmthBonus: 11,
        capacityBonus: 0,
        meltBonus: 0.9
      }
    }
  },
  yard: {
    key: 'yard',
    title: 'Yard & lighting',
    levels: {
      1: {
        level: 1,
        label: 'Firewood rack & porch lamp',
        woodCost: 0,
        coalCost: 0,
        warmthBonus: 1,
        capacityBonus: 0,
        meltBonus: 0
      },
      2: {
        level: 2,
        label: 'Brass streetlamp & depot',
        woodCost: 12,
        coalCost: 6,
        warmthBonus: 3,
        capacityBonus: 0,
        meltBonus: 0.7
      },
      3: {
        level: 3,
        label: 'Blazing brazier & twin lamps',
        woodCost: 20,
        coalCost: 12,
        warmthBonus: 7,
        capacityBonus: 0,
        meltBonus: 1.5
      }
    }
  }
};

export const EXTERIOR_ITEM_ORDER: ExteriorItemKey[] = [
  'roof',
  'walls',
  'porch',
  'chimney',
  'yard'
];

export interface InteriorLevelConfig {
  level: InteriorLevel;
  label: string;
  woodCost: number;
  coalCost: number;
  warmthBonus: number; // °C added to interior temp
  capacityBonus: number; // extra citizen beds
  comfortScore: number; // contribution toward 100% comfort
}

export interface InteriorItemDefinition {
  key: InteriorItemKey;
  title: string;
  levels: Record<InteriorLevel, InteriorLevelConfig>;
}

export const INTERIOR_ITEMS: Record<InteriorItemKey, InteriorItemDefinition> = {
  bed: {
    key: 'bed',
    title: 'Sleeping Beds',
    levels: {
      1: {
        level: 1,
        label: 'Twin double beds (4 beds)',
        woodCost: 0,
        coalCost: 0,
        warmthBonus: 0,
        capacityBonus: 0,
        comfortScore: 5
      },
      2: {
        level: 2,
        label: 'Fur double beds + loft bunk (6 beds)',
        woodCost: 14,
        coalCost: 4,
        warmthBonus: 3,
        capacityBonus: 2,
        comfortScore: 11
      },
      3: {
        level: 3,
        label: 'Dual brass bunk suites (8 beds)',
        woodCost: 24,
        coalCost: 10,
        warmthBonus: 6,
        capacityBonus: 4,
        comfortScore: 18
      }
    }
  },
  stove: {
    key: 'stove',
    title: 'Indoor Stove',
    levels: {
      1: {
        level: 1,
        label: 'Iron Potbelly Stove',
        woodCost: 0,
        coalCost: 0,
        warmthBonus: 3,
        capacityBonus: 0,
        comfortScore: 5
      },
      2: {
        level: 2,
        label: 'Brick Hearth & Kettle',
        woodCost: 15,
        coalCost: 10,
        warmthBonus: 8,
        capacityBonus: 0,
        comfortScore: 12
      },
      3: {
        level: 3,
        label: 'Grand Stone Fireplace',
        woodCost: 24,
        coalCost: 18,
        warmthBonus: 14,
        capacityBonus: 0,
        comfortScore: 18
      }
    }
  },
  insulation: {
    key: 'insulation',
    title: 'Walls & Curtains',
    levels: {
      1: {
        level: 1,
        label: 'Drafty Plank Walls',
        woodCost: 0,
        coalCost: 0,
        warmthBonus: 0,
        capacityBonus: 0,
        comfortScore: 4
      },
      2: {
        level: 2,
        label: 'Paneling & Wool Curtains',
        woodCost: 14,
        coalCost: 6,
        warmthBonus: 5,
        capacityBonus: 0,
        comfortScore: 11
      },
      3: {
        level: 3,
        label: 'Tapestry & Copper Heat-Pipes',
        woodCost: 22,
        coalCost: 14,
        warmthBonus: 10,
        capacityBonus: 0,
        comfortScore: 17
      }
    }
  },
  carpet: {
    key: 'carpet',
    title: 'Floor Carpet',
    levels: {
      1: {
        level: 1,
        label: 'Woven Burlap Mat',
        woodCost: 0,
        coalCost: 0,
        warmthBonus: 1,
        capacityBonus: 0,
        comfortScore: 4
      },
      2: {
        level: 2,
        label: 'Stitched Wool Hearth Rug',
        woodCost: 12,
        coalCost: 4,
        warmthBonus: 4,
        capacityBonus: 0,
        comfortScore: 10
      },
      3: {
        level: 3,
        label: 'Plush Fur & Ornate Carpet',
        woodCost: 20,
        coalCost: 8,
        warmthBonus: 8,
        capacityBonus: 0,
        comfortScore: 16
      }
    }
  },
  table: {
    key: 'table',
    title: 'Table & Seating',
    levels: {
      1: {
        level: 1,
        label: 'Supply Crate & Stool',
        woodCost: 0,
        coalCost: 0,
        warmthBonus: 0,
        capacityBonus: 0,
        comfortScore: 4
      },
      2: {
        level: 2,
        label: 'Plank Dining Table',
        woodCost: 10,
        coalCost: 0,
        warmthBonus: 1,
        capacityBonus: 0,
        comfortScore: 10
      },
      3: {
        level: 3,
        label: 'Hearth Banquet Table',
        woodCost: 18,
        coalCost: 6,
        warmthBonus: 2,
        capacityBonus: 0,
        comfortScore: 16
      }
    }
  },
  lamp: {
    key: 'lamp',
    title: 'Interior Lamp',
    levels: {
      1: {
        level: 1,
        label: 'Tallow Candle',
        woodCost: 0,
        coalCost: 0,
        warmthBonus: 0,
        capacityBonus: 0,
        comfortScore: 4
      },
      2: {
        level: 2,
        label: 'Brass Oil Table Lamp',
        woodCost: 8,
        coalCost: 6,
        warmthBonus: 2,
        capacityBonus: 0,
        comfortScore: 10
      },
      3: {
        level: 3,
        label: 'Standing Brass Lanterns',
        woodCost: 14,
        coalCost: 12,
        warmthBonus: 4,
        capacityBonus: 0,
        comfortScore: 15
      }
    }
  }
};

export const INTERIOR_ITEM_ORDER: InteriorItemKey[] = [
  'stove',
  'insulation',
  'bed',
  'carpet',
  'table',
  'lamp'
];

export type HunterUpgradeKey = 'butcher' | 'storage' | 'gear' | 'hearth' | 'exterior';

export interface HunterUpgradeState {
  butcher: InteriorLevel;
  storage: InteriorLevel;
  gear: InteriorLevel;
  hearth: InteriorLevel;
  exterior: InteriorLevel;
}

export interface HunterUpgradeLevelConfig {
  level: InteriorLevel;
  label: string;
  woodCost: number;
  coalCost: number;
  meatPerHunt: number;
  yieldMultiplier: number;
  workerSlotsBonus: number;
  huntSpeedBonus: number;
  warmthBonus: number;
}

export interface HunterUpgradeDef {
  key: HunterUpgradeKey;
  title: string;
  levels: Record<InteriorLevel, HunterUpgradeLevelConfig>;
}

export const HUNTER_UPGRADES: Record<HunterUpgradeKey, HunterUpgradeDef> = {
  butcher: {
    key: 'butcher',
    title: 'Butcher table & extraction',
    levels: {
      1: {
        level: 1,
        label: 'Timber chopping block',
        woodCost: 0,
        coalCost: 0,
        meatPerHunt: 5,
        yieldMultiplier: 1.0,
        workerSlotsBonus: 0,
        huntSpeedBonus: 0,
        warmthBonus: 0
      },
      2: {
        level: 2,
        label: 'Iron butcher bench & hooks',
        woodCost: 16,
        coalCost: 6,
        meatPerHunt: 8,
        yieldMultiplier: 1.0,
        workerSlotsBonus: 0,
        huntSpeedBonus: 0.15,
        warmthBonus: 0
      },
      3: {
        level: 3,
        label: 'Master extraction pulley counter',
        woodCost: 26,
        coalCost: 12,
        meatPerHunt: 12,
        yieldMultiplier: 1.0,
        workerSlotsBonus: 0,
        huntSpeedBonus: 0.3,
        warmthBonus: 0
      }
    }
  },
  storage: {
    key: 'storage',
    title: 'Smokehouse & meat storage',
    levels: {
      1: {
        level: 1,
        label: 'Snow-packed meat crates (∞ cap)',
        woodCost: 0,
        coalCost: 0,
        meatPerHunt: 0,
        yieldMultiplier: 1.0,
        workerSlotsBonus: 0,
        huntSpeedBonus: 0,
        warmthBonus: 1
      },
      2: {
        level: 2,
        label: 'Curing racks & brine barrels (∞ cap)',
        woodCost: 14,
        coalCost: 8,
        meatPerHunt: 0,
        yieldMultiplier: 1.25,
        workerSlotsBonus: 0,
        huntSpeedBonus: 0,
        warmthBonus: 3
      },
      3: {
        level: 3,
        label: 'Stone smokehouse cellar (∞ cap)',
        woodCost: 24,
        coalCost: 14,
        meatPerHunt: 0,
        yieldMultiplier: 1.55,
        workerSlotsBonus: 0,
        huntSpeedBonus: 0,
        warmthBonus: 5
      }
    }
  },
  gear: {
    key: 'gear',
    title: 'Hunting gear & hunter slots',
    levels: {
      1: {
        level: 1,
        label: 'Wooden spears & snares (2 hunters)',
        woodCost: 0,
        coalCost: 0,
        meatPerHunt: 0,
        yieldMultiplier: 1.0,
        workerSlotsBonus: 0,
        huntSpeedBonus: 0,
        warmthBonus: 0
      },
      2: {
        level: 2,
        label: 'Recurve bows & snowshoes (4 hunters)',
        woodCost: 18,
        coalCost: 6,
        meatPerHunt: 0,
        yieldMultiplier: 1.0,
        workerSlotsBonus: 2,
        huntSpeedBonus: 0.28,
        warmthBonus: 0
      },
      3: {
        level: 3,
        label: 'Arctic rifles & game sleds (6 hunters)',
        woodCost: 28,
        coalCost: 14,
        meatPerHunt: 0,
        yieldMultiplier: 1.0,
        workerSlotsBonus: 4,
        huntSpeedBonus: 0.6,
        warmthBonus: 0
      }
    }
  },
  hearth: {
    key: 'hearth',
    title: 'Workshop hearth & lamps',
    levels: {
      1: {
        level: 1,
        label: 'Iron firebox & candle',
        woodCost: 0,
        coalCost: 0,
        meatPerHunt: 0,
        yieldMultiplier: 1.0,
        workerSlotsBonus: 0,
        huntSpeedBonus: 0,
        warmthBonus: 10
      },
      2: {
        level: 2,
        label: 'Curing cauldron & brass lamps',
        woodCost: 14,
        coalCost: 8,
        meatPerHunt: 0,
        yieldMultiplier: 1.0,
        workerSlotsBonus: 0,
        huntSpeedBonus: 0,
        warmthBonus: 18
      },
      3: {
        level: 3,
        label: 'Grand stone smoker hearth',
        woodCost: 22,
        coalCost: 16,
        meatPerHunt: 0,
        yieldMultiplier: 1.0,
        workerSlotsBonus: 0,
        huntSpeedBonus: 0,
        warmthBonus: 28
      }
    }
  },
  exterior: {
    key: 'exterior',
    title: 'Lodge exterior & drying yard',
    levels: {
      1: {
        level: 1,
        label: 'Timber lodge & antler crest',
        woodCost: 0,
        coalCost: 0,
        meatPerHunt: 0,
        yieldMultiplier: 1.0,
        workerSlotsBonus: 0,
        huntSpeedBonus: 0,
        warmthBonus: 4
      },
      2: {
        level: 2,
        label: 'Cobble yard & iron roof ribs',
        woodCost: 16,
        coalCost: 6,
        meatPerHunt: 0,
        yieldMultiplier: 1.0,
        workerSlotsBonus: 0,
        huntSpeedBonus: 0,
        warmthBonus: 10
      },
      3: {
        level: 3,
        label: 'Stone terrace, cupola & brazier',
        woodCost: 26,
        coalCost: 14,
        meatPerHunt: 0,
        yieldMultiplier: 1.0,
        workerSlotsBonus: 0,
        huntSpeedBonus: 0,
        warmthBonus: 18
      }
    }
  }
};

export const HUNTER_UPGRADE_ORDER: HunterUpgradeKey[] = [
  'gear',
  'butcher',
  'storage',
  'hearth',
  'exterior'
];

export interface HunterLodgeData {
  id: string;
  name: string;
  plotId: string;
  ring: 'inner' | 'outer';
  angle: number;
  radius: number;
  x: number;
  z: number;
  tier: DormTier;
  upgrades: HunterUpgradeState;
  storedMeat: number; // Unlimited cold-room storage capacity (∞)!
  displayMeat: number; // Fresh meat currently stocked on the front display counter (0..8)
  totalExtracted: number;
  insideCount: number;
  interiorTemp: number;
  warmthBand: WarmthBand;
  buildProgress: number;
}

export type CookhouseUpgradeKey = 'kitchen' | 'dining' | 'serving' | 'larder' | 'exterior';

export interface CookhouseUpgradeState {
  kitchen: InteriorLevel;
  dining: InteriorLevel;
  serving: InteriorLevel;
  larder: InteriorLevel;
  exterior: InteriorLevel;
}

export interface CookhouseUpgradeLevelConfig {
  level: InteriorLevel;
  label: string;
  woodCost: number;
  coalCost: number;
  mealsPerBatch: number; // meals cooked from 2 raw meat
  cookSlotsBonus: number;
  cookSpeedBonus: number;
  carryMeatBonus: number;
  mealQualityBonus: number; // extra hunger & morale per meal eaten
  warmthBonus: number;
}

export interface CookhouseUpgradeDef {
  key: CookhouseUpgradeKey;
  title: string;
  levels: Record<InteriorLevel, CookhouseUpgradeLevelConfig>;
}

export const COOKHOUSE_UPGRADES: Record<CookhouseUpgradeKey, CookhouseUpgradeDef> = {
  kitchen: {
    key: 'kitchen',
    title: 'Flame-broiler kitchen',
    levels: {
      1: {
        level: 1,
        label: 'Flame-Broiler Grill & Fryer (2 day + 2 night)',
        woodCost: 0,
        coalCost: 0,
        mealsPerBatch: 4,
        cookSlotsBonus: 0,
        cookSpeedBonus: 0,
        carryMeatBonus: 0,
        mealQualityBonus: 0,
        warmthBonus: 12
      },
      2: {
        level: 2,
        label: 'Dual Whopper Broiler Line (3 day + 3 night)',
        woodCost: 18,
        coalCost: 8,
        mealsPerBatch: 6,
        cookSlotsBonus: 1,
        cookSpeedBonus: 0.3,
        carryMeatBonus: 0,
        mealQualityBonus: 5,
        warmthBonus: 20
      },
      3: {
        level: 3,
        label: 'Flagship 24/7 Kitchen Suite (4 day + 4 night)',
        woodCost: 28,
        coalCost: 16,
        mealsPerBatch: 9,
        cookSlotsBonus: 2,
        cookSpeedBonus: 0.65,
        carryMeatBonus: 0,
        mealQualityBonus: 12,
        warmthBonus: 30
      }
    }
  },
  dining: {
    key: 'dining',
    title: 'Dining hall & washroom',
    levels: {
      1: {
        level: 1,
        label: 'Red booths & customer washroom',
        woodCost: 0,
        coalCost: 0,
        mealsPerBatch: 0,
        cookSlotsBonus: 0,
        cookSpeedBonus: 0,
        carryMeatBonus: 0,
        mealQualityBonus: 0,
        warmthBonus: 2
      },
      2: {
        level: 2,
        label: 'Expanded booths, soda bar & tiled washroom',
        woodCost: 16,
        coalCost: 4,
        mealsPerBatch: 0,
        cookSlotsBonus: 0,
        cookSpeedBonus: 0,
        carryMeatBonus: 0,
        mealQualityBonus: 12,
        warmthBonus: 5
      },
      3: {
        level: 3,
        label: 'Grand flagship Burger King lounge',
        woodCost: 26,
        coalCost: 10,
        mealsPerBatch: 0,
        cookSlotsBonus: 0,
        cookSpeedBonus: 0,
        carryMeatBonus: 0,
        mealQualityBonus: 24,
        warmthBonus: 9
      }
    }
  },
  serving: {
    key: 'serving',
    title: 'Order counter & kiosks',
    levels: {
      1: {
        level: 1,
        label: 'Digital menu counter & POS',
        woodCost: 0,
        coalCost: 0,
        mealsPerBatch: 0,
        cookSlotsBonus: 0,
        cookSpeedBonus: 0,
        carryMeatBonus: 0,
        mealQualityBonus: 0,
        warmthBonus: 0
      },
      2: {
        level: 2,
        label: 'Dual POS, self-order kiosks & pass-thru',
        woodCost: 14,
        coalCost: 6,
        mealsPerBatch: 0,
        cookSlotsBonus: 0,
        cookSpeedBonus: 0.18,
        carryMeatBonus: 0,
        mealQualityBonus: 6,
        warmthBonus: 2
      },
      3: {
        level: 3,
        label: 'Express 24/7 smart counter & warmers',
        woodCost: 22,
        coalCost: 12,
        mealsPerBatch: 0,
        cookSlotsBonus: 0,
        cookSpeedBonus: 0.35,
        carryMeatBonus: 0,
        mealQualityBonus: 14,
        warmthBonus: 4
      }
    }
  },
  larder: {
    key: 'larder',
    title: 'Walk-in cold store & pantry',
    levels: {
      1: {
        level: 1,
        label: 'Cold burger store (6 beef/trip)',
        woodCost: 0,
        coalCost: 0,
        mealsPerBatch: 0,
        cookSlotsBonus: 0,
        cookSpeedBonus: 0,
        carryMeatBonus: 0,
        mealQualityBonus: 0,
        warmthBonus: 1
      },
      2: {
        level: 2,
        label: 'Walk-in freezer & bun racks (10 beef/trip)',
        woodCost: 14,
        coalCost: 6,
        mealsPerBatch: 0,
        cookSlotsBonus: 0,
        cookSpeedBonus: 0.1,
        carryMeatBonus: 4,
        mealQualityBonus: 4,
        warmthBonus: 3
      },
      3: {
        level: 3,
        label: '24/7 industrial cold store (16 beef/trip)',
        woodCost: 22,
        coalCost: 12,
        mealsPerBatch: 0,
        cookSlotsBonus: 0,
        cookSpeedBonus: 0.2,
        carryMeatBonus: 10,
        mealQualityBonus: 8,
        warmthBonus: 5
      }
    }
  },
  exterior: {
    key: 'exterior',
    title: 'Burger King facade & crown',
    levels: {
      1: {
        level: 1,
        label: 'Modern charcoal & cedar storefront',
        woodCost: 0,
        coalCost: 0,
        mealsPerBatch: 0,
        cookSlotsBonus: 0,
        cookSpeedBonus: 0,
        carryMeatBonus: 0,
        mealQualityBonus: 0,
        warmthBonus: 4
      },
      2: {
        level: 2,
        label: 'Illuminated crown emblem & patio',
        woodCost: 16,
        coalCost: 6,
        mealsPerBatch: 0,
        cookSlotsBonus: 0,
        cookSpeedBonus: 0,
        carryMeatBonus: 0,
        mealQualityBonus: 0,
        warmthBonus: 10
      },
      3: {
        level: 3,
        label: 'Flagship glowing Burger King tower',
        woodCost: 26,
        coalCost: 14,
        mealsPerBatch: 0,
        cookSlotsBonus: 0,
        cookSpeedBonus: 0,
        carryMeatBonus: 0,
        mealQualityBonus: 0,
        warmthBonus: 18
      }
    }
  }
};

export const COOKHOUSE_UPGRADE_ORDER: CookhouseUpgradeKey[] = [
  'kitchen',
  'dining',
  'serving',
  'larder',
  'exterior'
];

export interface CookhouseData {
  id: string;
  name: string;
  plotId: string;
  ring: 'inner' | 'outer';
  angle: number;
  radius: number;
  x: number;
  z: number;
  tier: DormTier;
  upgrades: CookhouseUpgradeState;
  rawMeatStock: number; // raw meat collected from Hunter's Lodges ready to cook
  cookedMeals: number; // ready hot meals served during Lunch & Dinner
  totalMealsServed: number;
  insideCooks: number;
  insideDiners: number;
  interiorTemp: number;
  warmthBand: WarmthBand;
  buildProgress: number;
}

export interface RadialPlot {
  id: string;
  ring: 'inner' | 'outer';
  angle: number;
  radius: number;
  x: number;
  z: number;
  dormId: string | null;
  hunterLodgeId: string | null;
  cookhouseId: string | null;
  sawmillId: string | null;
  carpentryId: string | null;
  exportHouseId: string | null;
  hospitalId: string | null;
  coalMineId: string | null;
  coalRefineryId: string | null;
  armyCampId: string | null;
  prisonId: string | null;
  greenhouseId: string | null;
}

export const BUILD_HUNTER_WOOD_COST = 30;
export const BUILD_COOKHOUSE_WOOD_COST = 35;
export const BUILD_SAWMILL_WOOD_COST = 28;
export const BUILD_CARPENTRY_WOOD_COST = 32;
export const BUILD_EXPORT_WOOD_COST = 36;

export type ExportUpgradeKey = 'packing' | 'storage' | 'wagon' | 'trade' | 'exterior';

export interface ExportUpgradeState {
  packing: InteriorLevel;
  storage: InteriorLevel;
  wagon: InteriorLevel;
  trade: InteriorLevel;
  exterior: InteriorLevel;
}

export interface ExportUpgradeLevelConfig {
  level: InteriorLevel;
  label: string;
  woodCost: number;
  coalCost: number;
  workerSlotsBonus: number;
  packSpeedBonus: number;
  boxCapacity: number;
  goldPerBoxBonus: number;
  wagonSpeedBonus: number;
  warmthBonus: number;
}

export interface ExportUpgradeDefinition {
  key: ExportUpgradeKey;
  title: string;
  levels: Record<InteriorLevel, ExportUpgradeLevelConfig>;
}

export const EXPORT_UPGRADES: Record<ExportUpgradeKey, ExportUpgradeDefinition> = {
  packing: {
    key: 'packing',
    title: 'Packing Benches',
    levels: {
      1: {
        level: 1,
        label: 'Manual crating tables',
        woodCost: 0,
        coalCost: 0,
        workerSlotsBonus: 0,
        packSpeedBonus: 0,
        boxCapacity: 0,
        goldPerBoxBonus: 0,
        wagonSpeedBonus: 0,
        warmthBonus: 0
      },
      2: {
        level: 2,
        label: 'Strapping & nailer benches',
        woodCost: 18,
        coalCost: 8,
        workerSlotsBonus: 1,
        packSpeedBonus: 0.25,
        boxCapacity: 0,
        goldPerBoxBonus: 0,
        wagonSpeedBonus: 0,
        warmthBonus: 0
      },
      3: {
        level: 3,
        label: 'Guild export packing line',
        woodCost: 30,
        coalCost: 16,
        workerSlotsBonus: 2,
        packSpeedBonus: 0.5,
        boxCapacity: 0,
        goldPerBoxBonus: 0,
        wagonSpeedBonus: 0,
        warmthBonus: 2
      }
    }
  },
  storage: {
    key: 'storage',
    title: 'Crate Staging Bay',
    levels: {
      1: {
        level: 1,
        label: 'Grand freight bay (10 boxes)',
        woodCost: 0,
        coalCost: 0,
        workerSlotsBonus: 0,
        packSpeedBonus: 0,
        boxCapacity: 10,
        goldPerBoxBonus: 0,
        wagonSpeedBonus: 0,
        warmthBonus: 0
      },
      2: {
        level: 2,
        label: 'Braced dual-tier pallets (14 boxes)',
        woodCost: 16,
        coalCost: 6,
        workerSlotsBonus: 0,
        packSpeedBonus: 0,
        boxCapacity: 14,
        goldPerBoxBonus: 5,
        wagonSpeedBonus: 0,
        warmthBonus: 1
      },
      3: {
        level: 3,
        label: 'Grand trade exchange dock (18 boxes)',
        woodCost: 26,
        coalCost: 12,
        workerSlotsBonus: 0,
        packSpeedBonus: 0,
        boxCapacity: 18,
        goldPerBoxBonus: 10,
        wagonSpeedBonus: 0,
        warmthBonus: 2
      }
    }
  },
  wagon: {
    key: 'wagon',
    title: 'Horse-Drawn Wagon',
    levels: {
      1: {
        level: 1,
        label: 'Timber cargo cart & 2 horses',
        woodCost: 0,
        coalCost: 0,
        workerSlotsBonus: 0,
        packSpeedBonus: 0,
        boxCapacity: 0,
        goldPerBoxBonus: 0,
        wagonSpeedBonus: 0,
        warmthBonus: 0
      },
      2: {
        level: 2,
        label: 'Iron-rimmed caravan wagon',
        woodCost: 18,
        coalCost: 8,
        workerSlotsBonus: 0,
        packSpeedBonus: 0,
        boxCapacity: 0,
        goldPerBoxBonus: 5,
        wagonSpeedBonus: 1.8,
        warmthBonus: 0
      },
      3: {
        level: 3,
        label: 'Brass royal trade coach',
        woodCost: 28,
        coalCost: 16,
        workerSlotsBonus: 0,
        packSpeedBonus: 0,
        boxCapacity: 0,
        goldPerBoxBonus: 12,
        wagonSpeedBonus: 3.6,
        warmthBonus: 0
      }
    }
  },
  trade: {
    key: 'trade',
    title: 'Merchant Ledger & Contracts',
    levels: {
      1: {
        level: 1,
        label: 'Local outpost charter (25g/box)',
        woodCost: 0,
        coalCost: 0,
        workerSlotsBonus: 0,
        packSpeedBonus: 0,
        boxCapacity: 0,
        goldPerBoxBonus: 0,
        wagonSpeedBonus: 0,
        warmthBonus: 0
      },
      2: {
        level: 2,
        label: 'City guild contract (+12g/box)',
        woodCost: 16,
        coalCost: 10,
        workerSlotsBonus: 0,
        packSpeedBonus: 0.1,
        boxCapacity: 0,
        goldPerBoxBonus: 12,
        wagonSpeedBonus: 0,
        warmthBonus: 2
      },
      3: {
        level: 3,
        label: 'Imperial furniture tariff (+28g/box)',
        woodCost: 26,
        coalCost: 16,
        workerSlotsBonus: 0,
        packSpeedBonus: 0.2,
        boxCapacity: 0,
        goldPerBoxBonus: 28,
        wagonSpeedBonus: 0,
        warmthBonus: 4
      }
    }
  },
  exterior: {
    key: 'exterior',
    title: 'Depot Facade & Dock',
    levels: {
      1: {
        level: 1,
        label: 'Timber freight depot',
        woodCost: 0,
        coalCost: 0,
        workerSlotsBonus: 0,
        packSpeedBonus: 0,
        boxCapacity: 0,
        goldPerBoxBonus: 0,
        wagonSpeedBonus: 0,
        warmthBonus: 4
      },
      2: {
        level: 2,
        label: 'Merchant awning & stone dock',
        woodCost: 18,
        coalCost: 8,
        workerSlotsBonus: 0,
        packSpeedBonus: 0,
        boxCapacity: 0,
        goldPerBoxBonus: 0,
        wagonSpeedBonus: 0,
        warmthBonus: 10
      },
      3: {
        level: 3,
        label: 'Grand trade house & brazier',
        woodCost: 28,
        coalCost: 14,
        workerSlotsBonus: 0,
        packSpeedBonus: 0,
        boxCapacity: 0,
        goldPerBoxBonus: 0,
        wagonSpeedBonus: 0,
        warmthBonus: 17
      }
    }
  }
};

export const EXPORT_UPGRADE_ORDER: ExportUpgradeKey[] = [
  'packing',
  'storage',
  'wagon',
  'trade',
  'exterior'
];

export type ExportWagonState = 'docked' | 'departing' | 'returning';

export interface ExportHouseData {
  id: string;
  name: string;
  plotId: string;
  ring: 'inner' | 'outer';
  angle: number;
  radius: number;
  x: number;
  z: number;
  tier: DormTier;
  upgrades: ExportUpgradeState;
  unpackedFurniture: number; // chairs & tables received from Carpentry waiting to be boxed
  unpackedCoal: number; // refined briquettes or raw coal waiting to be boxed
  unpackedCrops: number; // fresh crops received from Greenhouse waiting to be boxed
  unpackedMeat: number; // cured meat barrels received from Hunter's Lodge
  unpackedLumber: number; // seasoned cut timber bundles received from Sawmill
  packedBoxes: number; // total sealed shipping crates ready for export
  packedCoalBoxes: number; // iron-bound coal freight crates
  packedCropBoxes: number; // emerald green crop crates
  packedMeatBoxes: number; // crimson-banded salted meat barrels
  packedLumberBoxes: number; // copper-tied lumber bundles
  maxBoxes: number; // crate threshold that enables the Export button
  wagonState: ExportWagonState;
  totalExports: number;
  totalGoldEarned: number;
  insideCount: number;
  interiorTemp: number;
  warmthBand: WarmthBand;
  buildProgress: number;
  customRotY?: number;
}

export type SawmillUpgradeKey = 'sawbench' | 'splitter' | 'storage' | 'hearth' | 'exterior';

export interface SawmillUpgradeState {
  sawbench: InteriorLevel;
  splitter: InteriorLevel;
  storage: InteriorLevel;
  hearth: InteriorLevel;
  exterior: InteriorLevel;
}

export interface SawmillUpgradeLevelConfig {
  level: InteriorLevel;
  label: string;
  woodCost: number;
  coalCost: number;
  woodPerCut: number;
  workerSlotsBonus: number;
  cutSpeedBonus: number;
  yieldMultiplier: number;
  warmthBonus: number;
}

export interface SawmillUpgradeDefinition {
  key: SawmillUpgradeKey;
  title: string;
  levels: Record<InteriorLevel, SawmillUpgradeLevelConfig>;
}

export const SAWMILL_UPGRADES: Record<SawmillUpgradeKey, SawmillUpgradeDefinition> = {
  sawbench: {
    key: 'sawbench',
    title: 'Timber Sawbench',
    levels: {
      1: {
        level: 1,
        label: 'Manual crosscut sawbench',
        woodCost: 0,
        coalCost: 0,
        woodPerCut: 8,
        workerSlotsBonus: 0,
        cutSpeedBonus: 0,
        yieldMultiplier: 1,
        warmthBonus: 0
      },
      2: {
        level: 2,
        label: 'Geared circular rip-saw',
        woodCost: 18,
        coalCost: 8,
        woodPerCut: 13,
        workerSlotsBonus: 1,
        cutSpeedBonus: 0.25,
        yieldMultiplier: 1,
        warmthBonus: 0
      },
      3: {
        level: 3,
        label: 'Steam twin-blade mill',
        woodCost: 30,
        coalCost: 16,
        woodPerCut: 20,
        workerSlotsBonus: 2,
        cutSpeedBonus: 0.5,
        yieldMultiplier: 1,
        warmthBonus: 2
      }
    }
  },
  splitter: {
    key: 'splitter',
    title: 'Firewood Splitting Bay',
    levels: {
      1: {
        level: 1,
        label: 'Chopping stump & splitting axe',
        woodCost: 0,
        coalCost: 0,
        woodPerCut: 2,
        workerSlotsBonus: 0,
        cutSpeedBonus: 0,
        yieldMultiplier: 1,
        warmthBonus: 0
      },
      2: {
        level: 2,
        label: 'Iron wedge splitting bench',
        woodCost: 16,
        coalCost: 6,
        woodPerCut: 5,
        workerSlotsBonus: 0,
        cutSpeedBonus: 0.18,
        yieldMultiplier: 1,
        warmthBonus: 0
      },
      3: {
        level: 3,
        label: 'Flywheel log splitter',
        woodCost: 26,
        coalCost: 14,
        woodPerCut: 9,
        workerSlotsBonus: 0,
        cutSpeedBonus: 0.36,
        yieldMultiplier: 1,
        warmthBonus: 0
      }
    }
  },
  storage: {
    key: 'storage',
    title: 'Lumber Storage Racks',
    levels: {
      1: {
        level: 1,
        label: 'Timber log cribs (∞ cap)',
        woodCost: 0,
        coalCost: 0,
        woodPerCut: 0,
        workerSlotsBonus: 0,
        cutSpeedBonus: 0,
        yieldMultiplier: 1.0,
        warmthBonus: 0
      },
      2: {
        level: 2,
        label: 'Seasoned plank shed (+25%)',
        woodCost: 16,
        coalCost: 6,
        woodPerCut: 0,
        workerSlotsBonus: 0,
        cutSpeedBonus: 0,
        yieldMultiplier: 1.25,
        warmthBonus: 0
      },
      3: {
        level: 3,
        label: 'Kiln-dried lumber loft (+55%)',
        woodCost: 28,
        coalCost: 12,
        woodPerCut: 0,
        workerSlotsBonus: 0,
        cutSpeedBonus: 0,
        yieldMultiplier: 1.55,
        warmthBonus: 2
      }
    }
  },
  hearth: {
    key: 'hearth',
    title: 'Sawdust Stove',
    levels: {
      1: {
        level: 1,
        label: 'Iron sawdust burner',
        woodCost: 0,
        coalCost: 0,
        woodPerCut: 0,
        workerSlotsBonus: 0,
        cutSpeedBonus: 0,
        yieldMultiplier: 1,
        warmthBonus: 5
      },
      2: {
        level: 2,
        label: 'Brick drying stove',
        woodCost: 14,
        coalCost: 10,
        woodPerCut: 0,
        workerSlotsBonus: 0,
        cutSpeedBonus: 0,
        yieldMultiplier: 1,
        warmthBonus: 11
      },
      3: {
        level: 3,
        label: 'Brass steam boiler hearth',
        woodCost: 22,
        coalCost: 18,
        woodPerCut: 0,
        workerSlotsBonus: 0,
        cutSpeedBonus: 0,
        yieldMultiplier: 1,
        warmthBonus: 18
      }
    }
  },
  exterior: {
    key: 'exterior',
    title: 'Mill Facade & Yard',
    levels: {
      1: {
        level: 1,
        label: 'Timber millhouse',
        woodCost: 0,
        coalCost: 0,
        woodPerCut: 0,
        workerSlotsBonus: 0,
        cutSpeedBonus: 0,
        yieldMultiplier: 1,
        warmthBonus: 4
      },
      2: {
        level: 2,
        label: 'Iron-ribbed mill & apron',
        woodCost: 18,
        coalCost: 8,
        woodPerCut: 0,
        workerSlotsBonus: 0,
        cutSpeedBonus: 0,
        yieldMultiplier: 1,
        warmthBonus: 10
      },
      3: {
        level: 3,
        label: 'Grand lumberworks & brazier',
        woodCost: 28,
        coalCost: 14,
        woodPerCut: 0,
        workerSlotsBonus: 0,
        cutSpeedBonus: 0,
        yieldMultiplier: 1,
        warmthBonus: 17
      }
    }
  }
};

export const SAWMILL_UPGRADE_ORDER: SawmillUpgradeKey[] = [
  'sawbench',
  'splitter',
  'storage',
  'hearth',
  'exterior'
];

export interface SawmillData {
  id: string;
  name: string;
  plotId: string;
  ring: 'inner' | 'outer';
  angle: number;
  radius: number;
  x: number;
  z: number;
  tier: DormTier;
  upgrades: SawmillUpgradeState;
  storedWood: number; // Unlimited cut timber & split firewood stored here!
  rawLogStock: number; // Freshly felled tree logs waiting at the Sawmill intake cradle!
  totalCutWood: number;
  insideCount: number;
  interiorTemp: number;
  warmthBand: WarmthBand;
  buildProgress: number;
}

export type CarpentryUpgradeKey = 'bench' | 'lathe' | 'kiln' | 'showroom' | 'exterior';

export interface CarpentryUpgradeState {
  bench: InteriorLevel;
  lathe: InteriorLevel;
  kiln: InteriorLevel;
  showroom: InteriorLevel;
  exterior: InteriorLevel;
}

export interface CarpentryUpgradeLevelConfig {
  level: InteriorLevel;
  label: string;
  woodCost: number;
  coalCost: number;
  goodsPerCraft: number;
  fuelPerCraft: number; // seasoned firewood fuel added to Furnace!
  workerSlotsBonus: number;
  craftSpeedBonus: number;
  comfortBonus: number;
  warmthBonus: number;
}

export interface CarpentryUpgradeDefinition {
  key: CarpentryUpgradeKey;
  title: string;
  levels: Record<InteriorLevel, CarpentryUpgradeLevelConfig>;
}

export const CARPENTRY_UPGRADES: Record<CarpentryUpgradeKey, CarpentryUpgradeDefinition> = {
  bench: {
    key: 'bench',
    title: "Joiner's Workbenches",
    levels: {
      1: {
        level: 1,
        label: 'Hand-plane joinery bench',
        woodCost: 0,
        coalCost: 0,
        goodsPerCraft: 2,
        fuelPerCraft: 4,
        workerSlotsBonus: 0,
        craftSpeedBonus: 0,
        comfortBonus: 2,
        warmthBonus: 0
      },
      2: {
        level: 2,
        label: 'Twin cabinetmaker benches',
        woodCost: 18,
        coalCost: 8,
        goodsPerCraft: 4,
        fuelPerCraft: 6,
        workerSlotsBonus: 1,
        craftSpeedBonus: 0.22,
        comfortBonus: 5,
        warmthBonus: 0
      },
      3: {
        level: 3,
        label: 'Master furniture guild floor',
        woodCost: 30,
        coalCost: 16,
        goodsPerCraft: 6,
        fuelPerCraft: 9,
        workerSlotsBonus: 2,
        craftSpeedBonus: 0.45,
        comfortBonus: 9,
        warmthBonus: 2
      }
    }
  },
  lathe: {
    key: 'lathe',
    title: 'Wood-Turning Lathe',
    levels: {
      1: {
        level: 1,
        label: 'Treadle pole lathe & chisels',
        woodCost: 0,
        coalCost: 0,
        goodsPerCraft: 0,
        fuelPerCraft: 0,
        workerSlotsBonus: 0,
        craftSpeedBonus: 0,
        comfortBonus: 2,
        warmthBonus: 0
      },
      2: {
        level: 2,
        label: 'Flywheel spindle lathe',
        woodCost: 16,
        coalCost: 8,
        goodsPerCraft: 1,
        fuelPerCraft: 0,
        workerSlotsBonus: 0,
        craftSpeedBonus: 0.24,
        comfortBonus: 5,
        warmthBonus: 0
      },
      3: {
        level: 3,
        label: 'Steam-driven precision lathe',
        woodCost: 26,
        coalCost: 14,
        goodsPerCraft: 2,
        fuelPerCraft: 0,
        workerSlotsBonus: 0,
        craftSpeedBonus: 0.48,
        comfortBonus: 9,
        warmthBonus: 0
      }
    }
  },
  kiln: {
    key: 'kiln',
    title: 'Firewood Kiln & Press',
    levels: {
      1: {
        level: 1,
        label: 'Kindling & firewood bundle rack',
        woodCost: 0,
        coalCost: 0,
        goodsPerCraft: 0,
        fuelPerCraft: 4,
        workerSlotsBonus: 0,
        craftSpeedBonus: 0,
        comfortBonus: 0,
        warmthBonus: 4
      },
      2: {
        level: 2,
        label: 'Wood-briquette fuel press',
        woodCost: 16,
        coalCost: 8,
        goodsPerCraft: 0,
        fuelPerCraft: 9,
        workerSlotsBonus: 0,
        craftSpeedBonus: 0.1,
        comfortBonus: 0,
        warmthBonus: 10
      },
      3: {
        level: 3,
        label: 'Charcoal & dry-kiln retort',
        woodCost: 26,
        coalCost: 16,
        goodsPerCraft: 0,
        fuelPerCraft: 16,
        workerSlotsBonus: 0,
        craftSpeedBonus: 0.2,
        comfortBonus: 0,
        warmthBonus: 16
      }
    }
  },
  showroom: {
    key: 'showroom',
    title: 'Furniture Display Rack',
    levels: {
      1: {
        level: 1,
        label: 'Crafted stools & plank tables',
        woodCost: 0,
        coalCost: 0,
        goodsPerCraft: 0,
        fuelPerCraft: 0,
        workerSlotsBonus: 0,
        craftSpeedBonus: 0,
        comfortBonus: 3,
        warmthBonus: 0
      },
      2: {
        level: 2,
        label: 'Carved chairs & dining sets',
        woodCost: 14,
        coalCost: 6,
        goodsPerCraft: 0,
        fuelPerCraft: 0,
        workerSlotsBonus: 0,
        craftSpeedBonus: 0,
        comfortBonus: 7,
        warmthBonus: 1
      },
      3: {
        level: 3,
        label: 'Master oak furniture gallery',
        woodCost: 24,
        coalCost: 12,
        goodsPerCraft: 0,
        fuelPerCraft: 0,
        workerSlotsBonus: 0,
        craftSpeedBonus: 0,
        comfortBonus: 12,
        warmthBonus: 3
      }
    }
  },
  exterior: {
    key: 'exterior',
    title: 'Workshop Facade & Yard',
    levels: {
      1: {
        level: 1,
        label: 'Artisan timber joinery',
        woodCost: 0,
        coalCost: 0,
        goodsPerCraft: 0,
        fuelPerCraft: 0,
        workerSlotsBonus: 0,
        craftSpeedBonus: 0,
        comfortBonus: 0,
        warmthBonus: 4
      },
      2: {
        level: 2,
        label: 'Slate-roofed craft hall',
        woodCost: 18,
        coalCost: 8,
        goodsPerCraft: 0,
        fuelPerCraft: 0,
        workerSlotsBonus: 0,
        craftSpeedBonus: 0,
        comfortBonus: 0,
        warmthBonus: 10
      },
      3: {
        level: 3,
        label: 'Guildhall terrace & brazier',
        woodCost: 28,
        coalCost: 14,
        goodsPerCraft: 0,
        fuelPerCraft: 0,
        workerSlotsBonus: 0,
        craftSpeedBonus: 0,
        comfortBonus: 0,
        warmthBonus: 17
      }
    }
  }
};

export const CARPENTRY_UPGRADE_ORDER: CarpentryUpgradeKey[] = [
  'bench',
  'lathe',
  'kiln',
  'showroom',
  'exterior'
];

export interface CarpentryData {
  id: string;
  name: string;
  plotId: string;
  ring: 'inner' | 'outer';
  angle: number;
  radius: number;
  x: number;
  z: number;
  tier: DormTier;
  upgrades: CarpentryUpgradeState;
  rawWoodStock: number; // lumber collected from Sawmills ready to craft
  craftedGoods: number; // tables, chairs, stools & household woodwork crafted!
  firewoodBurned: number; // cumulative firewood fuel sent to burn in the Furnace!
  insideCount: number;
  interiorTemp: number;
  warmthBand: WarmthBand;
  buildProgress: number;
}

export type HouseStyle = 'cottage' | 'villa' | 'mansion';

export interface HouseStyleSpec {
  key: HouseStyle;
  label: string;
  subtitle: string;
  woodCost: number;
  baseBeds: number;
  width: number;
  depth: number;
  scaleX: number;
  scaleZ: number;
  accentHex: number;
}

export const HOUSE_STYLES: Record<HouseStyle, HouseStyleSpec> = {
  cottage: {
    key: 'cottage',
    label: 'Studio Cottage',
    subtitle: 'Small · 5.6×4.4m · 2–6 beds',
    woodCost: 20,
    baseBeds: 2,
    width: 5.6,
    depth: 4.4,
    scaleX: 0.78,
    scaleZ: 0.85,
    accentHex: 0xc28a56
  },
  villa: {
    key: 'villa',
    label: 'Family Villa',
    subtitle: 'Medium · 7.2×5.2m · 4–8 beds',
    woodCost: 25,
    baseBeds: 4,
    width: 7.2,
    depth: 5.2,
    scaleX: 1.0,
    scaleZ: 1.0,
    accentHex: 0x3b6e8c
  },
  mansion: {
    key: 'mansion',
    label: 'Luxury Mansion',
    subtitle: 'Large · 8.4×5.8m · 6–10 beds',
    woodCost: 38,
    baseBeds: 6,
    width: 8.4,
    depth: 5.8,
    scaleX: 1.16,
    scaleZ: 1.12,
    accentHex: 0xd9a84e
  }
};

export interface CustomRoadSegment {
  id: string;
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  length: number;
  angle: number;
}

export interface DormData {
  id: string;
  name: string;
  plotId: string;
  ring: 'inner' | 'outer';
  angle: number;
  radius: number;
  x: number;
  z: number;
  houseStyle?: HouseStyle;
  customRotY?: number;
  tier: DormTier;
  exterior: DormExteriorState;
  interior: DormInteriorState;
  occupants: number;
  insideCount: number;
  sleepingCount: number;
  interiorTemp: number;
  warmthBand: WarmthBand;
  comfortScore: number;
  buildProgress: number;
}

export interface RoomAdvice {
  itemKey: InteriorItemKey | null;
  urgent: boolean;
  message: string;
}

export interface FurnaceConfig {
  level: FurnaceLevel;
  label: string;
  heatBonus: number;
  warmRadius: number;
  coalPerMinute: number;
  lightIntensity: number;
  emberRate: number;
}

export interface DormTierConfig {
  tier: DormTier;
  name: string;
  capacity: number;
  insulationBonus: number;
  upgradeWoodCost: number;
  upgradeCoalCost: number;
  snowMeltRadius: number;
  envEnhancements: string[];
}

export const FURNACE_LEVELS: Record<FurnaceLevel, FurnaceConfig> = {
  0: {
    level: 0,
    label: 'OFF',
    heatBonus: 0,
    warmRadius: 5.5,
    coalPerMinute: 0,
    lightIntensity: 0.4,
    emberRate: 0
  },
  1: {
    level: 1,
    label: 'LOW',
    heatBonus: 24,
    warmRadius: 23.0,
    coalPerMinute: 4,
    lightIntensity: 48,
    emberRate: 0.45
  },
  2: {
    level: 2,
    label: 'MEDIUM',
    heatBonus: 38,
    warmRadius: 36.5,
    coalPerMinute: 8.5,
    lightIntensity: 82,
    emberRate: 0.85
  },
  3: {
    level: 3,
    label: 'OVERDRIVE',
    heatBonus: 54,
    warmRadius: 52.0,
    coalPerMinute: 15,
    lightIntensity: 130,
    emberRate: 1.6
  }
};

export const DORM_TIERS: Record<DormTier, DormTierConfig> = {
  1: {
    tier: 1,
    name: 'Small Timber Dorm',
    capacity: 4,
    insulationBonus: 12,
    upgradeWoodCost: 25,
    upgradeCoalCost: 0,
    snowMeltRadius: 4.5,
    envEnhancements: [
      'Clears radial footpath toward the Central Furnace',
      'Adds warm porch lantern and stove chimney smoke',
      'Zoom close to reveal & upgrade 6 interior room systems'
    ]
  },
  2: {
    tier: 2,
    name: 'Insulated Bunkhouse',
    capacity: 6,
    insulationBonus: 23,
    upgradeWoodCost: 35,
    upgradeCoalCost: 15,
    snowMeltRadius: 6.0,
    envEnhancements: [
      'Lays warm cobblestone forecourt & standing streetlamp',
      'Installs iron roof braces and copper radiator pipes',
      'Houses 6+ citizens with +11°C extra storm insulation'
    ]
  },
  3: {
    tier: 3,
    name: 'Frost-Fortified Warm Lodge',
    capacity: 8,
    insulationBonus: 36,
    upgradeWoodCost: 55,
    upgradeCoalCost: 30,
    snowMeltRadius: 7.6,
    envEnhancements: [
      'Ignites outdoor brazier & brass roof heat cupola',
      'Clears a broad snow-free terrace around the lodge',
      'Withstands Polar Whiteout storms for 8+ citizens'
    ]
  }
};

export const BUILD_DORM_WOOD_COST = 25;

// =========================================================================
// GRAND HOSPITAL / ARCTIC INFIRMARY (TREATS SICK CITIZENS)
// =========================================================================

export const BUILD_HOSPITAL_WOOD_COST = 42;

export type HospitalUpgradeKey = 'beds' | 'apothecary' | 'surgery' | 'hearth' | 'exterior';

export interface HospitalUpgradeState {
  beds: InteriorLevel;
  apothecary: InteriorLevel;
  surgery: InteriorLevel;
  hearth: InteriorLevel;
  exterior: InteriorLevel;
}

export interface HospitalLevelConfig {
  level: InteriorLevel;
  label: string;
  woodCost: number;
  coalCost: number;
  warmthBonus: number;
  bedCount: number;
  doctorSlots: number;
  healRateBonus: number;
}

export interface HospitalUpgradeDefinition {
  key: HospitalUpgradeKey;
  title: string;
  levels: Record<InteriorLevel, HospitalLevelConfig>;
}

export const HOSPITAL_UPGRADE_ORDER: HospitalUpgradeKey[] = [
  'beds',
  'apothecary',
  'surgery',
  'hearth',
  'exterior'
];

export const HOSPITAL_UPGRADES: Record<HospitalUpgradeKey, HospitalUpgradeDefinition> = {
  beds: {
    key: 'beds',
    title: 'Patient ward beds',
    levels: {
      1: { level: 1, label: '4 iron ward cots', woodCost: 0, coalCost: 0, warmthBonus: 2, bedCount: 4, doctorSlots: 2, healRateBonus: 0 },
      2: { level: 2, label: '6 curtained recovery beds', woodCost: 20, coalCost: 8, warmthBonus: 4, bedCount: 6, doctorSlots: 3, healRateBonus: 1.5 },
      3: { level: 3, label: '8 heated infirmary suites', woodCost: 34, coalCost: 18, warmthBonus: 7, bedCount: 8, doctorSlots: 4, healRateBonus: 3.0 }
    }
  },
  apothecary: {
    key: 'apothecary',
    title: 'Apothecary & elixir lab',
    levels: {
      1: { level: 1, label: 'Herbal mortar bench', woodCost: 0, coalCost: 0, warmthBonus: 1, bedCount: 0, doctorSlots: 0, healRateBonus: 1.0 },
      2: { level: 2, label: 'Brass distillation flasks', woodCost: 18, coalCost: 8, warmthBonus: 2, bedCount: 0, doctorSlots: 0, healRateBonus: 3.2 },
      3: { level: 3, label: 'Spinning tonic centrifuge', woodCost: 30, coalCost: 16, warmthBonus: 4, bedCount: 0, doctorSlots: 0, healRateBonus: 6.0 }
    }
  },
  surgery: {
    key: 'surgery',
    title: 'Examination & surgery bay',
    levels: {
      1: { level: 1, label: 'Timber exam table', woodCost: 0, coalCost: 0, warmthBonus: 1, bedCount: 0, doctorSlots: 0, healRateBonus: 1.0 },
      2: { level: 2, label: 'Brass surgical lamp & tray', woodCost: 20, coalCost: 10, warmthBonus: 2, bedCount: 0, doctorSlots: 0, healRateBonus: 3.0 },
      3: { level: 3, label: 'Steam monitor surgical suite', woodCost: 32, coalCost: 18, warmthBonus: 3, bedCount: 0, doctorSlots: 0, healRateBonus: 5.5 }
    }
  },
  hearth: {
    key: 'hearth',
    title: 'Steam boiler & sterilizer',
    levels: {
      1: { level: 1, label: 'Cast-iron ward stove', woodCost: 0, coalCost: 0, warmthBonus: 14, bedCount: 0, doctorSlots: 0, healRateBonus: 0.5 },
      2: { level: 2, label: 'Copper steam radiator pipes', woodCost: 18, coalCost: 12, warmthBonus: 24, bedCount: 0, doctorSlots: 0, healRateBonus: 1.5 },
      3: { level: 3, label: 'Brass sterilizer boiler', woodCost: 30, coalCost: 22, warmthBonus: 36, bedCount: 0, doctorSlots: 0, healRateBonus: 2.8 }
    }
  },
  exterior: {
    key: 'exterior',
    title: 'Hospital facade & cupola',
    levels: {
      1: { level: 1, label: 'Ivory civic infirmary', woodCost: 0, coalCost: 0, warmthBonus: 2, bedCount: 0, doctorSlots: 0, healRateBonus: 0 },
      2: { level: 2, label: 'Stone portico & warm lamps', woodCost: 22, coalCost: 10, warmthBonus: 5, bedCount: 0, doctorSlots: 0, healRateBonus: 0 },
      3: { level: 3, label: 'Grand cupola & brass cross', woodCost: 36, coalCost: 20, warmthBonus: 10, bedCount: 0, doctorSlots: 0, healRateBonus: 0 }
    }
  }
};

export interface HospitalData {
  id: string;
  name: string;
  plotId: string;
  ring: 'inner' | 'outer';
  angle: number;
  radius: number;
  x: number;
  z: number;
  tier: DormTier;
  upgrades: HospitalUpgradeState;
  medicineStock: number;
  totalCured: number;
  doctorsInside: number;
  patientsInside: number;
  maxBeds: number;
  interiorTemp: number;
  warmthBand: WarmthBand;
  buildProgress: number;
}

// =========================================================================
// COAL EXTRACTION MINE & COAL REFINERY (BRICK / COKE / BRIQUETTE WORKS)
// =========================================================================

export const BUILD_COAL_MINE_WOOD_COST = 34;
export const BUILD_COAL_REFINERY_WOOD_COST = 38;

export type CoalMineUpgradeKey = 'drill' | 'conveyor' | 'crusher' | 'hearth' | 'exterior';

export interface CoalMineUpgradeState {
  drill: InteriorLevel;
  conveyor: InteriorLevel;
  crusher: InteriorLevel;
  hearth: InteriorLevel;
  exterior: InteriorLevel;
}

export interface CoalMineLevelConfig {
  level: InteriorLevel;
  label: string;
  woodCost: number;
  coalCost: number;
  warmthBonus: number;
  workerSlots: number;
  coalYield: number;
  speedMult: number;
}

export interface CoalMineUpgradeDefinition {
  key: CoalMineUpgradeKey;
  title: string;
  levels: Record<InteriorLevel, CoalMineLevelConfig>;
}

export const COAL_MINE_UPGRADE_ORDER: CoalMineUpgradeKey[] = [
  'drill',
  'conveyor',
  'crusher',
  'hearth',
  'exterior'
];

export const COAL_MINE_UPGRADES: Record<CoalMineUpgradeKey, CoalMineUpgradeDefinition> = {
  drill: {
    key: 'drill',
    title: 'Steam auger drill rig',
    levels: {
      1: { level: 1, label: 'Iron hand-feed auger', woodCost: 0, coalCost: 0, warmthBonus: 1, workerSlots: 2, coalYield: 6, speedMult: 1.0 },
      2: { level: 2, label: 'Geared steam core drill', woodCost: 18, coalCost: 8, warmthBonus: 2, workerSlots: 3, coalYield: 10, speedMult: 1.25 },
      3: { level: 3, label: 'Twin brass rotary bore', woodCost: 30, coalCost: 16, warmthBonus: 4, workerSlots: 4, coalYield: 15, speedMult: 1.55 }
    }
  },
  conveyor: {
    key: 'conveyor',
    title: 'Ore belt & rail cart',
    levels: {
      1: { level: 1, label: 'Timber chute & ore cart', woodCost: 0, coalCost: 0, warmthBonus: 0, workerSlots: 0, coalYield: 0, speedMult: 1.0 },
      2: { level: 2, label: 'Powered belt conveyor', woodCost: 16, coalCost: 6, warmthBonus: 1, workerSlots: 0, coalYield: 2, speedMult: 1.15 },
      3: { level: 3, label: 'Dual-track tipper hoist', woodCost: 26, coalCost: 14, warmthBonus: 2, workerSlots: 0, coalYield: 4, speedMult: 1.35 }
    }
  },
  crusher: {
    key: 'crusher',
    title: 'Jaw crusher & screen',
    levels: {
      1: { level: 1, label: 'Manual hammer mill', woodCost: 0, coalCost: 0, warmthBonus: 1, workerSlots: 0, coalYield: 0, speedMult: 1.0 },
      2: { level: 2, label: 'Heavy iron jaw crusher', woodCost: 18, coalCost: 8, warmthBonus: 2, workerSlots: 0, coalYield: 3, speedMult: 1.15 },
      3: { level: 3, label: 'Brass twin-jaw breaker', woodCost: 28, coalCost: 14, warmthBonus: 3, workerSlots: 0, coalYield: 6, speedMult: 1.3 }
    }
  },
  hearth: {
    key: 'hearth',
    title: 'Miner braziers & boiler',
    levels: {
      1: { level: 1, label: 'Cast-iron mine stove', woodCost: 0, coalCost: 0, warmthBonus: 10, workerSlots: 0, coalYield: 0, speedMult: 1.0 },
      2: { level: 2, label: 'Steam radiator ducts', woodCost: 16, coalCost: 10, warmthBonus: 18, workerSlots: 0, coalYield: 0, speedMult: 1.05 },
      3: { level: 3, label: 'Pressurized brass boiler', woodCost: 26, coalCost: 18, warmthBonus: 28, workerSlots: 0, coalYield: 0, speedMult: 1.12 }
    }
  },
  exterior: {
    key: 'exterior',
    title: 'Headframe & yard armor',
    levels: {
      1: { level: 1, label: 'Timber mine shaft frame', woodCost: 0, coalCost: 0, warmthBonus: 2, workerSlots: 0, coalYield: 0, speedMult: 1.0 },
      2: { level: 2, label: 'Iron-braced pulley tower', woodCost: 20, coalCost: 8, warmthBonus: 5, workerSlots: 0, coalYield: 0, speedMult: 1.0 },
      3: { level: 3, label: 'Heavy foundry headframe', woodCost: 32, coalCost: 16, warmthBonus: 9, workerSlots: 0, coalYield: 0, speedMult: 1.0 }
    }
  }
};

export interface CoalMineData {
  id: string;
  name: string;
  plotId: string;
  ring: 'inner' | 'outer';
  angle: number;
  radius: number;
  x: number;
  z: number;
  tier: DormTier;
  upgrades: CoalMineUpgradeState;
  rawCoalStock: number; // Unlimited raw coal hopper!
  totalMined: number;
  insideCount: number;
  interiorTemp: number;
  warmthBand: WarmthBand;
  buildProgress: number;
}

export type CoalRefineryUpgradeKey = 'kiln' | 'press' | 'scrubber' | 'hearth' | 'exterior';

export interface CoalRefineryUpgradeState {
  kiln: InteriorLevel;
  press: InteriorLevel;
  scrubber: InteriorLevel;
  hearth: InteriorLevel;
  exterior: InteriorLevel;
}

export interface CoalRefineryLevelConfig {
  level: InteriorLevel;
  label: string;
  woodCost: number;
  coalCost: number;
  warmthBonus: number;
  workerSlots: number;
  refinedYield: number;
  speedMult: number;
}

export interface CoalRefineryUpgradeDefinition {
  key: CoalRefineryUpgradeKey;
  title: string;
  levels: Record<InteriorLevel, CoalRefineryLevelConfig>;
}

export const COAL_REFINERY_UPGRADE_ORDER: CoalRefineryUpgradeKey[] = [
  'kiln',
  'press',
  'scrubber',
  'hearth',
  'exterior'
];

export const COAL_REFINERY_UPGRADES: Record<CoalRefineryUpgradeKey, CoalRefineryUpgradeDefinition> = {
  kiln: {
    key: 'kiln',
    title: 'Rotary coking kiln',
    levels: {
      1: { level: 1, label: 'Iron rotary drum kiln', woodCost: 0, coalCost: 0, warmthBonus: 4, workerSlots: 2, refinedYield: 6, speedMult: 1.0 },
      2: { level: 2, label: 'Brass-ringed furnace drum', woodCost: 20, coalCost: 8, warmthBonus: 8, workerSlots: 3, refinedYield: 10, speedMult: 1.25 },
      3: { level: 3, label: 'Triple-chamber coker', woodCost: 34, coalCost: 16, warmthBonus: 14, workerSlots: 4, refinedYield: 15, speedMult: 1.5 }
    }
  },
  press: {
    key: 'press',
    title: 'Briquette molding press',
    levels: {
      1: { level: 1, label: 'Hand-lever mold press', woodCost: 0, coalCost: 0, warmthBonus: 1, workerSlots: 0, refinedYield: 0, speedMult: 1.0 },
      2: { level: 2, label: 'Hydraulic stamp ram', woodCost: 18, coalCost: 8, warmthBonus: 2, workerSlots: 0, refinedYield: 3, speedMult: 1.18 },
      3: { level: 3, label: 'Brass auto-briquetter', woodCost: 30, coalCost: 16, warmthBonus: 3, workerSlots: 0, refinedYield: 6, speedMult: 1.38 }
    }
  },
  scrubber: {
    key: 'scrubber',
    title: 'Steam scrubber tower',
    levels: {
      1: { level: 1, label: 'Copper condenser pipe', woodCost: 0, coalCost: 0, warmthBonus: 2, workerSlots: 0, refinedYield: 0, speedMult: 1.0 },
      2: { level: 2, label: 'Dual-stage vapor tower', woodCost: 18, coalCost: 10, warmthBonus: 4, workerSlots: 0, refinedYield: 2, speedMult: 1.12 },
      3: { level: 3, label: 'Pressurized brass scrubber', woodCost: 28, coalCost: 16, warmthBonus: 6, workerSlots: 0, refinedYield: 4, speedMult: 1.26 }
    }
  },
  hearth: {
    key: 'hearth',
    title: 'Quenching & boiler bay',
    levels: {
      1: { level: 1, label: 'Slate quench trough', woodCost: 0, coalCost: 0, warmthBonus: 10, workerSlots: 0, refinedYield: 0, speedMult: 1.0 },
      2: { level: 2, label: 'Heat-recovery coils', woodCost: 16, coalCost: 10, warmthBonus: 18, workerSlots: 0, refinedYield: 0, speedMult: 1.05 },
      3: { level: 3, label: 'High-pressure steam core', woodCost: 26, coalCost: 18, warmthBonus: 28, workerSlots: 0, refinedYield: 0, speedMult: 1.12 }
    }
  },
  exterior: {
    key: 'exterior',
    title: 'Refinery brickworks shell',
    levels: {
      1: { level: 1, label: 'Red-brick industrial hall', woodCost: 0, coalCost: 0, warmthBonus: 2, workerSlots: 0, refinedYield: 0, speedMult: 1.0 },
      2: { level: 2, label: 'Twin iron smokestacks', woodCost: 20, coalCost: 10, warmthBonus: 5, workerSlots: 0, refinedYield: 0, speedMult: 1.0 },
      3: { level: 3, label: 'Grand copper condenser dome', woodCost: 34, coalCost: 18, warmthBonus: 10, workerSlots: 0, refinedYield: 0, speedMult: 1.0 }
    }
  }
};

export interface CoalRefineryData {
  id: string;
  name: string;
  plotId: string;
  ring: 'inner' | 'outer';
  angle: number;
  radius: number;
  x: number;
  z: number;
  tier: DormTier;
  upgrades: CoalRefineryUpgradeState;
  rawCoalInput: number;
  refinedCoalStock: number;
  totalRefined: number;
  totalBurned: number;
  insideCount: number;
  interiorTemp: number;
  warmthBand: WarmthBand;
  buildProgress: number;
}

// =========================================================================
// ARMY CAMP / SECURITY GARRISON
// =========================================================================

export const BUILD_ARMY_CAMP_WOOD_COST = 40;

export type ArmyCampUpgradeKey = 'barracks' | 'watchtower' | 'armory' | 'hearth' | 'exterior';

export interface ArmyCampUpgradeState {
  barracks: InteriorLevel;
  watchtower: InteriorLevel;
  armory: InteriorLevel;
  hearth: InteriorLevel;
  exterior: InteriorLevel;
}

export interface ArmyCampLevelConfig {
  level: InteriorLevel;
  label: string;
  woodCost: number;
  coalCost: number;
  warmthBonus: number;
  guardSlots: number;
  securityBonus: number;
}

export interface ArmyCampUpgradeDefinition {
  key: ArmyCampUpgradeKey;
  title: string;
  levels: Record<InteriorLevel, ArmyCampLevelConfig>;
}

export const ARMY_CAMP_UPGRADE_ORDER: ArmyCampUpgradeKey[] = [
  'barracks',
  'watchtower',
  'armory',
  'hearth',
  'exterior'
];

export const ARMY_CAMP_UPGRADES: Record<ArmyCampUpgradeKey, ArmyCampUpgradeDefinition> = {
  barracks: {
    key: 'barracks',
    title: 'Guard barracks & bunks',
    levels: {
      1: { level: 1, label: '3 timber guard cots', woodCost: 0, coalCost: 0, warmthBonus: 2, guardSlots: 3, securityBonus: 10 },
      2: { level: 2, label: '5 iron double-bunk suites', woodCost: 18, coalCost: 8, warmthBonus: 4, guardSlots: 5, securityBonus: 20 },
      3: { level: 3, label: '6 fortified officer quarters', woodCost: 30, coalCost: 16, warmthBonus: 7, guardSlots: 6, securityBonus: 32 }
    }
  },
  watchtower: {
    key: 'watchtower',
    title: 'Watchtower & beacon',
    levels: {
      1: { level: 1, label: 'Timber lookout post', woodCost: 0, coalCost: 0, warmthBonus: 1, guardSlots: 0, securityBonus: 12 },
      2: { level: 2, label: 'Sweeping brass searchlight', woodCost: 20, coalCost: 8, warmthBonus: 2, guardSlots: 0, securityBonus: 24 },
      3: { level: 3, label: 'Armored turret & alarm bell', woodCost: 32, coalCost: 16, warmthBonus: 4, guardSlots: 0, securityBonus: 38 }
    }
  },
  armory: {
    key: 'armory',
    title: 'Armory & sparring yard',
    levels: {
      1: { level: 1, label: 'Shield & halberd rack', woodCost: 0, coalCost: 0, warmthBonus: 0, guardSlots: 0, securityBonus: 10 },
      2: { level: 2, label: 'Steel rifles & ammo crates', woodCost: 18, coalCost: 8, warmthBonus: 1, guardSlots: 0, securityBonus: 22 },
      3: { level: 3, label: 'Brass tactical command table', woodCost: 30, coalCost: 16, warmthBonus: 2, guardSlots: 0, securityBonus: 34 }
    }
  },
  hearth: {
    key: 'hearth',
    title: 'Garrison stove & hearth',
    levels: {
      1: { level: 1, label: 'Cast-iron camp stove', woodCost: 0, coalCost: 0, warmthBonus: 12, guardSlots: 0, securityBonus: 0 },
      2: { level: 2, label: 'Heavy brick hearth', woodCost: 16, coalCost: 10, warmthBonus: 22, guardSlots: 0, securityBonus: 5 },
      3: { level: 3, label: 'Brass war-room boiler', woodCost: 26, coalCost: 18, warmthBonus: 34, guardSlots: 0, securityBonus: 10 }
    }
  },
  exterior: {
    key: 'exterior',
    title: 'Palisade & garrison flag',
    levels: {
      1: { level: 1, label: 'Timber bollard outpost', woodCost: 0, coalCost: 0, warmthBonus: 2, guardSlots: 0, securityBonus: 5 },
      2: { level: 2, label: 'Iron-banded palisade', woodCost: 20, coalCost: 10, warmthBonus: 5, guardSlots: 0, securityBonus: 12 },
      3: { level: 3, label: 'Bastion walls & banners', woodCost: 32, coalCost: 18, warmthBonus: 9, guardSlots: 0, securityBonus: 22 }
    }
  }
};

export interface ArmyCampData {
  id: string;
  name: string;
  plotId: string;
  ring: 'inner' | 'outer';
  angle: number;
  radius: number;
  x: number;
  z: number;
  tier: DormTier;
  upgrades: ArmyCampUpgradeState;
  drillsCompleted: number;
  guardsInside: number;
  guardsOutside: number;
  patrolsActive: number;
  interiorTemp: number;
  warmthBand: WarmthBand;
  buildProgress: number;
}

// =========================================================================
// PRISON / CITY GUARDHOUSE & DETENTION CELLS
// =========================================================================

export const BUILD_PRISON_WOOD_COST = 36;

export type PrisonUpgradeKey = 'cells' | 'security' | 'yard' | 'hearth' | 'exterior';

export interface PrisonUpgradeState {
  cells: InteriorLevel;
  security: InteriorLevel;
  yard: InteriorLevel;
  hearth: InteriorLevel;
  exterior: InteriorLevel;
}

export interface PrisonLevelConfig {
  level: InteriorLevel;
  label: string;
  woodCost: number;
  coalCost: number;
  warmthBonus: number;
  cellCapacity: number;
  guardSlots: number;
}

export interface PrisonUpgradeDefinition {
  key: PrisonUpgradeKey;
  title: string;
  levels: Record<InteriorLevel, PrisonLevelConfig>;
}

export const PRISON_UPGRADE_ORDER: PrisonUpgradeKey[] = [
  'cells',
  'security',
  'yard',
  'hearth',
  'exterior'
];

export const PRISON_UPGRADES: Record<PrisonUpgradeKey, PrisonUpgradeDefinition> = {
  cells: {
    key: 'cells',
    title: 'Iron-barred holding cells',
    levels: {
      1: { level: 1, label: '2 barred stone cells', woodCost: 0, coalCost: 0, warmthBonus: 2, cellCapacity: 2, guardSlots: 2 },
      2: { level: 2, label: '4 bolted cellblock units', woodCost: 18, coalCost: 8, warmthBonus: 4, cellCapacity: 4, guardSlots: 3 },
      3: { level: 3, label: '6 maximum security cells', woodCost: 30, coalCost: 16, warmthBonus: 7, cellCapacity: 6, guardSlots: 4 }
    }
  },
  security: {
    key: 'security',
    title: 'Warden booking & keys',
    levels: {
      1: { level: 1, label: 'Oak booking desk & ledger', woodCost: 0, coalCost: 0, warmthBonus: 1, cellCapacity: 0, guardSlots: 0 },
      2: { level: 2, label: 'Brass key wall & shackles', woodCost: 16, coalCost: 6, warmthBonus: 2, cellCapacity: 0, guardSlots: 0 },
      3: { level: 3, label: 'Interrogation suite & lamp', woodCost: 28, coalCost: 14, warmthBonus: 4, cellCapacity: 0, guardSlots: 0 }
    }
  },
  yard: {
    key: 'yard',
    title: 'Corridor watch & lamps',
    levels: {
      1: { level: 1, label: 'Swinging watch lantern', woodCost: 0, coalCost: 0, warmthBonus: 0, cellCapacity: 0, guardSlots: 0 },
      2: { level: 2, label: 'Iron gate bars & bench', woodCost: 16, coalCost: 8, warmthBonus: 1, cellCapacity: 0, guardSlots: 0 },
      3: { level: 3, label: 'Dual alarm bell turret', woodCost: 28, coalCost: 14, warmthBonus: 2, cellCapacity: 0, guardSlots: 0 }
    }
  },
  hearth: {
    key: 'hearth',
    title: 'Cellblock boiler stove',
    levels: {
      1: { level: 1, label: 'Cast-iron stove', woodCost: 0, coalCost: 0, warmthBonus: 12, cellCapacity: 0, guardSlots: 0 },
      2: { level: 2, label: 'Heated radiator pipes', woodCost: 16, coalCost: 10, warmthBonus: 22, cellCapacity: 0, guardSlots: 0 },
      3: { level: 3, label: 'Brass stone boiler', woodCost: 26, coalCost: 18, warmthBonus: 32, cellCapacity: 0, guardSlots: 0 }
    }
  },
  exterior: {
    key: 'exterior',
    title: 'Granite fortress shell',
    levels: {
      1: { level: 1, label: 'Slate stone guardhouse', woodCost: 0, coalCost: 0, warmthBonus: 2, cellCapacity: 0, guardSlots: 0 },
      2: { level: 2, label: 'Iron corner buttresses', woodCost: 18, coalCost: 8, warmthBonus: 5, cellCapacity: 0, guardSlots: 0 },
      3: { level: 3, label: 'Heavy citadel prison', woodCost: 30, coalCost: 16, warmthBonus: 9, cellCapacity: 0, guardSlots: 0 }
    }
  }
};

export interface PrisonData {
  id: string;
  name: string;
  plotId: string;
  ring: 'inner' | 'outer';
  angle: number;
  radius: number;
  x: number;
  z: number;
  tier: DormTier;
  upgrades: PrisonUpgradeState;
  prisonersCount: number;
  maxPrisoners: number;
  reformedCount: number;
  guardsInside: number;
  interiorTemp: number;
  warmthBand: WarmthBand;
  buildProgress: number;
}

// =========================================================================
// GRAND GLASS GREENHOUSE / BOTANICAL CROP CONSERVATORY
// =========================================================================

export const BUILD_GREENHOUSE_WOOD_COST = 38;

export type GreenhouseUpgradeKey = 'beds' | 'irrigation' | 'lighting' | 'hearth' | 'exterior';

export interface GreenhouseUpgradeState {
  beds: InteriorLevel;
  irrigation: InteriorLevel;
  lighting: InteriorLevel;
  hearth: InteriorLevel;
  exterior: InteriorLevel;
}

export interface GreenhouseLevelConfig {
  level: InteriorLevel;
  label: string;
  woodCost: number;
  coalCost: number;
  warmthBonus: number;
  farmerSlots: number;
  cropYield: number;
}

export interface GreenhouseUpgradeDefinition {
  key: GreenhouseUpgradeKey;
  title: string;
  levels: Record<InteriorLevel, GreenhouseLevelConfig>;
}

export const GREENHOUSE_UPGRADE_ORDER: GreenhouseUpgradeKey[] = [
  'beds',
  'irrigation',
  'lighting',
  'hearth',
  'exterior'
];

export const GREENHOUSE_UPGRADES: Record<GreenhouseUpgradeKey, GreenhouseUpgradeDefinition> = {
  beds: {
    key: 'beds',
    title: 'Hydroponic crop beds',
    levels: {
      1: { level: 1, label: '4 cedar raised planter beds', woodCost: 0, coalCost: 0, warmthBonus: 1, farmerSlots: 2, cropYield: 3 },
      2: { level: 2, label: '6 beds & tomato trellises', woodCost: 18, coalCost: 8, warmthBonus: 3, farmerSlots: 3, cropYield: 5 },
      3: { level: 3, label: '6 golden harvest beds & herbs', woodCost: 30, coalCost: 16, warmthBonus: 5, farmerSlots: 4, cropYield: 7 }
    }
  },
  irrigation: {
    key: 'irrigation',
    title: 'Copper mist irrigation',
    levels: {
      1: { level: 1, label: 'Manual watering cans & tank', woodCost: 0, coalCost: 0, warmthBonus: 0, farmerSlots: 0, cropYield: 1 },
      2: { level: 2, label: 'Overhead misting bridge rail', woodCost: 16, coalCost: 8, warmthBonus: 2, farmerSlots: 0, cropYield: 2 },
      3: { level: 3, label: 'Pressurized copper drip lines', woodCost: 28, coalCost: 14, warmthBonus: 3, farmerSlots: 0, cropYield: 4 }
    }
  },
  lighting: {
    key: 'lighting',
    title: 'Botanical grow lamps',
    levels: {
      1: { level: 1, label: 'Iron wall lantern brackets', woodCost: 0, coalCost: 0, warmthBonus: 2, farmerSlots: 0, cropYield: 0 },
      2: { level: 2, label: 'Amber curved grow lamps', woodCost: 16, coalCost: 8, warmthBonus: 5, farmerSlots: 0, cropYield: 1 },
      3: { level: 3, label: 'Brass full-spectrum canopy', woodCost: 28, coalCost: 16, warmthBonus: 9, farmerSlots: 0, cropYield: 2 }
    }
  },
  hearth: {
    key: 'hearth',
    title: 'Conservatory steam boiler',
    levels: {
      1: { level: 1, label: 'Cast-iron garden heater', woodCost: 0, coalCost: 0, warmthBonus: 14, farmerSlots: 0, cropYield: 0 },
      2: { level: 2, label: 'Copper radiator manifold', woodCost: 18, coalCost: 10, warmthBonus: 24, farmerSlots: 0, cropYield: 1 },
      3: { level: 3, label: 'Brass climate boiler core', woodCost: 28, coalCost: 18, warmthBonus: 36, farmerSlots: 0, cropYield: 2 }
    }
  },
  exterior: {
    key: 'exterior',
    title: 'Glass conservatory dome',
    levels: {
      1: { level: 1, label: 'Stone knee-wall glasshouse', woodCost: 0, coalCost: 0, warmthBonus: 3, farmerSlots: 0, cropYield: 0 },
      2: { level: 2, label: 'Iron-mullion arched glazing', woodCost: 20, coalCost: 10, warmthBonus: 7, farmerSlots: 0, cropYield: 0 },
      3: { level: 3, label: 'Brass grand botanical dome', woodCost: 32, coalCost: 18, warmthBonus: 12, farmerSlots: 0, cropYield: 0 }
    }
  }
};

export interface GreenhouseData {
  id: string;
  name: string;
  plotId: string;
  ring: 'inner' | 'outer';
  angle: number;
  radius: number;
  x: number;
  z: number;
  tier: DormTier;
  upgrades: GreenhouseUpgradeState;
  storedCrops: number; // fresh vegetables & grain waiting for Cookhouse or Export
  totalHarvested: number;
  totalUsedByCook: number;
  totalExported: number;
  growthProgress: number; // 0..1 visual crop growth cycle
  insideCount: number;
  interiorTemp: number;
  warmthBand: WarmthBand;
  buildProgress: number;
}
