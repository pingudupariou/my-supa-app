import type React from 'react';
import type { ProductScenario } from '@/engine/productScenarios';
import { createContext, useContext, useState, useMemo, ReactNode, useCallback, useEffect, useRef } from 'react';
import { Product, Role, Expense, FundingRound, ProductPlanCategory } from '@/engine/types';
import { defaultProducts, defaultRoles, defaultExpenses, defaultFundingRounds } from '@/engine/defaults';
import { syncProductVolumes, channelPrices, unitCostAt, calculateTotalRevenue, calculateCOGS, calculatePayroll, calculateHeadcount, calculateTotalOpex, calculateTotalVolumes, calculateDepreciation } from '@/engine/calculations';
import { calculateTreasuryProjection, TreasuryProjection } from '@/engine/treasuryEngine';
import { calculateMonthlyTreasuryProjection, MonthlyTreasuryProjection, getDefaultMonthlyTreasuryConfig, MonthlyTreasuryConfig, LoanConfig } from '@/engine/monthlyTreasuryEngine';
import { calculateCapexByYear } from '@/engine/fundingNeedsCalculator';
import { GlobalRevenueConfig, defaultGlobalRevenueConfig, calculateGlobalRevenue, calculateGlobalCogs } from '@/components/product/GlobalRevenueEditor';
import { HistoricalYearData } from '@/components/valuation/EditableHistoricalFinancials';
import { ValuationMethod } from '@/engine/valuationMethods';
import { DilutionConfig, defaultDilutionConfig } from '@/components/valuation/DilutionSimulator';
import { IncomeStatementConfig, getDefaultIncomeStatementConfig } from '@/engine/incomeStatementConfig';
import { toast } from '@/hooks/use-toast';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/context/AuthContext';
import type { ActiveTabSaves, ActiveTabSave, SavedTabKey } from '@/lib/tabSaveData';
import { harmonizeProductPlan, type ProductCategoryMapping } from '@/engine/productCategories';

export type RevenueMode = 'by-product' | 'by-channel-global' | 'by-client';

export interface ClientRevenueEntry {
  clientId: string;
  clientName: string;
  categoryId: string | null;
  categoryName: string | null;
  channel: 'B2C' | 'B2B' | 'OEM';
  baseRevenue: number; // CA base year
  individualGrowthRate: number | null; // null = use global
  revenueByYear: Record<number, number>; // manual overrides per year
}

export interface ClientRevenueConfig {
  entries: ClientRevenueEntry[];
  growthRate: number;
  marginRate: number; // default margin
  marginB2C: number; // B2C specific margin
  marginByCategory: Record<string, number>; // categoryId -> margin rate
}

export interface ScenarioConfig {
  volumeAdjustment: number;
  priceAdjustment: number;
  opexAdjustment: number;
}

export interface StrategicOpexLine {
  id: string;
  name: string;
  amount: number;
}

export interface FundingPlanEntry {
  id: string;
  label: string;
  amountsByYear: Record<number, number>;
}

export interface FundingPlanConfig {
  enabled: boolean;
  entries: FundingPlanEntry[];
}

export interface SimpleOpexConfig {
  baseAmount: number;
  growthRate: number;
  strategicOpex: StrategicOpexLine[];
}

interface ScenarioSettings {
  startYear: number;
  durationYears: number;
  initialCash: number;
}

export interface ValuationConfig {
  selectedMethods: ValuationMethod[];
  valuationBasis: 'historical' | 'projected' | 'mixed' | 'average';
  historicalYear: number;
  projectedYear: number;
  mixWeight: number;
  averageYears: number[]; // années sélectionnées pour le calcul en moyenne
  valuationParams: {
    revenue_multiple: { multiple: number };
    ebitda_multiple: { multiple: number };
    ebit_multiple: { multiple: number };
    dcf: { discountRate: number; terminalGrowthRate: number };
    scorecard: { baseValuation: number; team: number; market: number; product: number; competition: number; marketing: number; fundingNeed: number };
    berkus: { soundIdea: number; prototype: number; qualityManagement: number; strategicRelationships: number; productRollout: number };
    risk_factor: { baseValuation: number; managementRisk: number; businessStage: number; legislation: number; manufacturing: number; salesMarketing: number; fundingCapital: number; competition: number; technology: number; litigation: number; international: number; reputation: number; potentialExit: number };
  };
  dilutionConfig: DilutionConfig;
  exitScenarios: {
    conservative: { year: number; exitMultiple: number; probability: number };
    base: { year: number; exitMultiple: number; probability: number };
    ambitious: { year: number; exitMultiple: number; probability: number };
  };
}

export const defaultValuationConfig: ValuationConfig = {
  selectedMethods: ['revenue_multiple', 'ebitda_multiple'],
  valuationBasis: 'projected',
  historicalYear: 2024,
  projectedYear: 2028,
  mixWeight: 0.5,
  averageYears: [],
  valuationParams: {
    revenue_multiple: { multiple: 4 },
    ebitda_multiple: { multiple: 8 },
    ebit_multiple: { multiple: 10 },
    dcf: { discountRate: 0.25, terminalGrowthRate: 0.03 },
    scorecard: { baseValuation: 3000000, team: 0.15, market: 0.20, product: 0.10, competition: -0.10, marketing: 0, fundingNeed: 0 },
    berkus: { soundIdea: 400000, prototype: 350000, qualityManagement: 300000, strategicRelationships: 200000, productRollout: 250000 },
    risk_factor: { baseValuation: 3000000, managementRisk: 1, businessStage: 0, legislation: 0, manufacturing: -1, salesMarketing: 1, fundingCapital: 0, competition: -1, technology: 1, litigation: 0, international: 0, reputation: 1, potentialExit: 1 },
  },
  dilutionConfig: { ...defaultDilutionConfig },
  exitScenarios: {
    conservative: { year: 2030, exitMultiple: 4, probability: 0.25 },
    base: { year: 2029, exitMultiple: 6, probability: 0.50 },
    ambitious: { year: 2028, exitMultiple: 10, probability: 0.25 },
  },
};

export interface VariableThreshold {
  id: string;
  thresholdAmount: number; // seuil en €
  percentOfBasis: number;  // % appliqué au-dessus de ce seuil
}

export interface HiringSimulationConfig {
  selectedRoleId: string;
  salaryOverride: number | null;
  displayMode: 'annual_loaded' | 'monthly_loaded' | 'monthly_net';
  coefCharges: number;
  coefNet: number;
  variableComp: {
    enabled: boolean;
    name: string;
    basis: 'ca' | 'marge_brute';
    percentOfBasis: number;
    useThresholds: boolean;
    thresholds: VariableThreshold[];
  };
}

export const defaultHiringSimulation: HiringSimulationConfig = {
  selectedRoleId: '',
  salaryOverride: null,
  displayMode: 'annual_loaded',
  coefCharges: 1.45,
  coefNet: 0.78,
  variableComp: {
    enabled: false, name: 'PER', basis: 'ca', percentOfBasis: 2,
    useThresholds: false,
    thresholds: [
      { id: 'th-1', thresholdAmount: 100000, percentOfBasis: 1 },
      { id: 'th-2', thresholdAmount: 200000, percentOfBasis: 2 },
    ],
  },
};

// Transport & expédition par mode de calcul du CA
export interface TransportModeConfig {
  enabled: boolean;
  type: 'percent' | 'fixed'; // % du CA ou montant fixe annuel
  percent: number;           // ex: 0.05 = 5 % du CA HT
  fixedAmount: number;       // montant annuel de référence (mode fixe)
  indexedToRevenue: boolean; // mode fixe : indexé sur la croissance du CA
}

export type TransportConfig = Record<RevenueMode, TransportModeConfig>;

export const defaultTransportModeConfig: TransportModeConfig = {
  enabled: false, type: 'percent', percent: 0, fixedAmount: 0, indexedToRevenue: true,
};

export const defaultTransportConfig: TransportConfig = {
  'by-product': { ...defaultTransportModeConfig },
  'by-channel-global': { ...defaultTransportModeConfig },
  'by-client': { ...defaultTransportModeConfig },
};

interface FinancialState {
  activeTabSaves: ActiveTabSaves;
  products: Product[];
  productCategories: ProductPlanCategory[];
  roles: Role[];
  expenses: Expense[];
  fundingRounds: FundingRound[];
  scenarioSettings: ScenarioSettings;
  scenarioConfigs: Record<string, ScenarioConfig>;
  activeScenarioId: 'conservative' | 'base' | 'ambitious';
  revenueMode: RevenueMode;
  globalRevenueConfig: GlobalRevenueConfig;
  clientRevenueConfig: ClientRevenueConfig;
  transportConfig: TransportConfig;
  opexMode: 'detailed' | 'simple';
  simpleOpexConfig: SimpleOpexConfig;
  hasUnsavedChanges: boolean;
  lastSaved: string | null;
  historicalData: HistoricalYearData[];
  excludeFundingFromTreasury: boolean;
  monthlyTreasuryConfig: MonthlyTreasuryConfig;
  valuationConfig: ValuationConfig;
  roadmapBlocks: Record<string, { startQ: number; durationQ: number }>;
  hiringSimulation: HiringSimulationConfig;
  fundingPlan: FundingPlanConfig;
  incomeStatementConfig: IncomeStatementConfig;
  financingOptions: FinancingOptions;
  bankLoans: LoanConfig[];
  productScenarios?: ProductScenario[];
}

export interface FinancingOptions { equity: boolean; bankLoan: boolean }

interface ComputedValues {
  totalDevCost: number;
  revenueByYear: { year: number; revenue: number; cogs: number }[];
  transportByYear: { year: number; transport: number }[];
  payrollByYear: { year: number; payroll: number; headcount: number }[];
  opexByYear: { year: number; opex: number; byCategory: Record<string, number> }[];
  capexByYear: { year: number; capex: number; depreciation: number }[];
  totalHeadcount: number;
  currentPayroll: number;
  treasuryProjection: TreasuryProjection;
  monthlyTreasuryProjection: MonthlyTreasuryProjection;
}

interface FinancialContextType {
  state: FinancialState;
  computed: ComputedValues;
  updateProducts: (products: Product[]) => void;
  addProduct: (product: Product) => void;
  removeProduct: (id: string) => void;
  updateRoles: (roles: Role[]) => void;
  addRole: (role: Role) => void;
  removeRole: (id: string) => void;
  updateExpenses: (expenses: Expense[]) => void;
  addExpense: (expense: Expense) => void;
  removeExpense: (id: string) => void;
  updateFundingRounds: (rounds: FundingRound[]) => void;
  updateScenarioSettings: (settings: Partial<ScenarioSettings>) => void;
  setActiveScenario: (id: 'conservative' | 'base' | 'ambitious') => void;
  updateScenarioConfig: (id: string, config: Partial<ScenarioConfig>) => void;
  setRevenueMode: (mode: RevenueMode) => void;
  updateGlobalRevenueConfig: (config: GlobalRevenueConfig) => void;
  updateClientRevenueConfig: (config: ClientRevenueConfig) => void;
  setOpexMode: (mode: 'detailed' | 'simple') => void;
  updateSimpleOpexConfig: (config: Partial<SimpleOpexConfig>) => void;
  setExcludeFundingFromTreasury: (exclude: boolean) => void;
  updateHistoricalData: (data: HistoricalYearData[]) => void;
  updateMonthlyTreasuryConfig: (config: MonthlyTreasuryConfig) => void;
  updateValuationConfig: (config: Partial<ValuationConfig>) => void;
  updateRoadmapBlocks: (blocks: Record<string, { startQ: number; durationQ: number }>) => void;
  updateHiringSimulation: (config: Partial<HiringSimulationConfig>) => void;
  updateFundingPlan: (config: Partial<FundingPlanConfig>) => void;
  updateIncomeStatementConfig: (config: Partial<IncomeStatementConfig>) => void;
  updateFinancingOptions: (options: Partial<FinancingOptions>) => void;
  updateBankLoans: (loans: LoanConfig[]) => void;
  updateProductScenarios: (scenarios: ProductScenario[]) => void;
  updateProductCategories: (categories: ProductPlanCategory[]) => void;
  updateTransportConfig: (mode: RevenueMode, config: Partial<TransportModeConfig>) => void;
  applyTabData: (partial: Partial<FinancialState>) => void;
  setActiveTabSave: (tabKey: SavedTabKey, save: ActiveTabSave | null) => void;
  persistLocal: () => void;
  saveAll: () => void;
}

const STATE_KEY = 'novaride_financial_state_v5';

function loadState(): FinancialState {
  try {
    const stored = localStorage.getItem(STATE_KEY);
    if (stored) {
      const parsed = JSON.parse(stored);
      {
        const d = getDefaultState();
        for (const k of Object.keys(d)) {
          if (parsed[k] === undefined || parsed[k] === null) parsed[k] = (d as any)[k];
        }
        parsed.scenarioSettings = { ...d.scenarioSettings, ...parsed.scenarioSettings };
        parsed.scenarioConfigs = { ...d.scenarioConfigs, ...parsed.scenarioConfigs };
      }
      // Ensure valuationConfig exists for older saved states
      if (!parsed.valuationConfig) {
        parsed.valuationConfig = { ...defaultValuationConfig };
      }
      // Ensure cogsPaymentTerms exists for older saved states
      if (parsed.monthlyTreasuryConfig && !parsed.monthlyTreasuryConfig.cogsPaymentTerms) {
        parsed.monthlyTreasuryConfig.cogsPaymentTerms = [{ delayMonths: 0, percentage: 100 }];
      }
      // Ensure excludeFundingFromTreasury defaults
      if (parsed.excludeFundingFromTreasury === undefined) {
        parsed.excludeFundingFromTreasury = false;
      }
      // Ensure funding rounds have quarter property
      if (parsed.fundingRounds) {
        parsed.fundingRounds = parsed.fundingRounds.map((r: any) => ({
          ...r,
          quarter: r.quarter || 'Q1',
        }));
      } else {
        parsed.fundingRounds = defaultFundingRounds;
      }
      // Ensure clientRevenueConfig exists
      if (!parsed.clientRevenueConfig) {
        parsed.clientRevenueConfig = { entries: [], growthRate: 0.15, marginRate: 0.5, marginB2C: 0.6, marginByCategory: {} };
      }
      // Ensure strategicOpex exists in simpleOpexConfig
      if (parsed.simpleOpexConfig && !parsed.simpleOpexConfig.strategicOpex) {
        parsed.simpleOpexConfig.strategicOpex = [];
      }
      // Ensure hiringSimulation exists
      if (!parsed.hiringSimulation) {
        parsed.hiringSimulation = { ...defaultHiringSimulation };
      }
      // Ensure fundingPlan exists
       if (!parsed.fundingPlan) {
        parsed.fundingPlan = { enabled: false, entries: [] };
      }
      if (!parsed.productCategories) {
        parsed.productCategories = [];
      }
      if (!parsed.incomeStatementConfig) {
        parsed.incomeStatementConfig = getDefaultIncomeStatementConfig();
      }
      parsed.products = syncProductVolumes(parsed.products);
      return parsed;
    }
  } catch {}
  return getDefaultState();
}

function getDefaultState(): FinancialState {
  return {
    activeTabSaves: {},
    products: defaultProducts,
    productCategories: [],
    roles: defaultRoles,
    expenses: defaultExpenses,
    fundingRounds: defaultFundingRounds,
    scenarioSettings: { startYear: 2025, durationYears: 6, initialCash: 50000 },
    scenarioConfigs: {
      conservative: { volumeAdjustment: -0.2, priceAdjustment: 0, opexAdjustment: -0.1 },
      base: { volumeAdjustment: 0, priceAdjustment: 0, opexAdjustment: 0 },
      ambitious: { volumeAdjustment: 0.3, priceAdjustment: 0.05, opexAdjustment: 0.1 },
    },
    activeScenarioId: 'base',
    revenueMode: 'by-product',
    globalRevenueConfig: defaultGlobalRevenueConfig,
    clientRevenueConfig: { entries: [], growthRate: 0.15, marginRate: 0.5, marginB2C: 0.6, marginByCategory: {} },
    transportConfig: {
      'by-product': { ...defaultTransportModeConfig },
      'by-channel-global': { ...defaultTransportModeConfig },
      'by-client': { ...defaultTransportModeConfig },
    },
    opexMode: 'detailed',
    simpleOpexConfig: { baseAmount: 200000, growthRate: 0.05, strategicOpex: [] },
    hasUnsavedChanges: false,
    lastSaved: null,
    historicalData: [
      { year: 2023, revenue: 200000, grossMargin: 0.65, payroll: 150000, externalCosts: 80000, depreciation: 20000 },
      { year: 2024, revenue: 450000, grossMargin: 0.68, payroll: 280000, externalCosts: 120000, depreciation: 35000 },
    ],
    excludeFundingFromTreasury: false,
    monthlyTreasuryConfig: getDefaultMonthlyTreasuryConfig(),
    valuationConfig: { ...defaultValuationConfig },
    roadmapBlocks: {},
    hiringSimulation: { ...defaultHiringSimulation },
    fundingPlan: { enabled: false, entries: [] },
    incomeStatementConfig: getDefaultIncomeStatementConfig(),
    financingOptions: { equity: true, bankLoan: false },
    bankLoans: [],
  };
}

// Keep one context instance across hot reloads so providers and consumers always match.
const contextStore = globalThis as unknown as { __financialContext?: React.Context<FinancialContextType | undefined> };
const FinancialContext = contextStore.__financialContext ?? createContext<FinancialContextType | undefined>(undefined);
contextStore.__financialContext = FinancialContext;

export function FinancialProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [storedState, setState] = useState<FinancialState>(loadState);
  const [categoryMappings, setCategoryMappings] = useState<ProductCategoryMapping[]>([]);
  const state = useMemo(() => harmonizeProductPlan(storedState, categoryMappings), [storedState, categoryMappings]);
  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    void supabase.from('category_mapping').select('original_name,official_category').then(({ data, error }) => {
      if (cancelled) return;
      if (error) { console.warn('Lecture des catégories officielles impossible:', error.message); return; }
      setCategoryMappings(data ?? []);
    });
    return () => { cancelled = true; };
  }, [user]);
  const [cloudLoaded, setCloudLoaded] = useState(false);
  const saveTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Load from Supabase on login
  useEffect(() => {
    if (!user || cloudLoaded) return;
    (async () => {
      try {
        // The plan is shared by the whole team: load the most recently saved version, whoever saved it.
        const { data } = await supabase
          .from('financial_scenarios')
          .select('state_data')
          .order('updated_at', { ascending: false })
          .limit(1)
          .maybeSingle();
        const workspace = localStorage.getItem(`${STATE_KEY}:work:${user.id}`);
        const loadedState = workspace ? JSON.parse(workspace) : data?.state_data;
        if (loadedState) {
          const cloudState = loadedState as FinancialState;
          if (!cloudState.valuationConfig) cloudState.valuationConfig = { ...defaultValuationConfig };
          // Ensure excludeFundingFromTreasury defaults for old saved states
          if (cloudState.excludeFundingFromTreasury === undefined) cloudState.excludeFundingFromTreasury = false;
          // Ensure funding rounds have quarter property
          if (cloudState.fundingRounds) {
            cloudState.fundingRounds = cloudState.fundingRounds.map(r => ({
              ...r,
              quarter: r.quarter || 'Q1',
            }));
          } else {
            cloudState.fundingRounds = defaultFundingRounds;
          }
          // Ensure monthlyTreasuryConfig exists
          if (!cloudState.monthlyTreasuryConfig) cloudState.monthlyTreasuryConfig = getDefaultMonthlyTreasuryConfig();
          if (cloudState.monthlyTreasuryConfig && !cloudState.monthlyTreasuryConfig.cogsPaymentTerms) {
            cloudState.monthlyTreasuryConfig.cogsPaymentTerms = [{ delayMonths: 0, percentage: 100 }];
          }
          // Ensure clientRevenueConfig exists
          if (!cloudState.clientRevenueConfig) cloudState.clientRevenueConfig = { entries: [], growthRate: 0.15, marginRate: 0.5, marginB2C: 0.6, marginByCategory: {} };
          // Ensure strategicOpex exists
           if (cloudState.simpleOpexConfig && !cloudState.simpleOpexConfig.strategicOpex) cloudState.simpleOpexConfig.strategicOpex = [];
           // Ensure hiringSimulation exists
           if (!cloudState.hiringSimulation) cloudState.hiringSimulation = { ...defaultHiringSimulation };
           if (!cloudState.fundingPlan) cloudState.fundingPlan = { enabled: false, entries: [] };
           if (!cloudState.productCategories) cloudState.productCategories = [];
           if (!cloudState.incomeStatementConfig) cloudState.incomeStatementConfig = getDefaultIncomeStatementConfig();
          {
            const d = getDefaultState();
            for (const k of Object.keys(d) as (keyof FinancialState)[]) {
              if (cloudState[k] === undefined || cloudState[k] === null) (cloudState as any)[k] = d[k];
            }
            cloudState.scenarioSettings = { ...d.scenarioSettings, ...cloudState.scenarioSettings };
            cloudState.scenarioConfigs = { ...d.scenarioConfigs, ...cloudState.scenarioConfigs };
          }
          setState({ ...cloudState, products: syncProductVolumes(cloudState.products), hasUnsavedChanges: false });
          localStorage.setItem(STATE_KEY, JSON.stringify(cloudState));
        }
      } catch (e) {
        console.warn('Failed to load from cloud:', e);
      } finally {
        setCloudLoaded(true);
      }
    })();
  }, [user, cloudLoaded]);

  // Local drafts retain opened tab identities across reloads without changing the shared global save.
  useEffect(() => {
    if (!cloudLoaded || !user) return;
    localStorage.setItem(`${STATE_KEY}:work:${user.id}`, JSON.stringify(state));
    localStorage.setItem(STATE_KEY, JSON.stringify(state));
  }, [state, cloudLoaded, user]);

  const markChanged = useCallback(() => {
    setState(prev => ({ ...prev, hasUnsavedChanges: true }));
  }, []);

  const updateProducts = useCallback((products: Product[]) => { setState(prev => ({ ...prev, products: syncProductVolumes(products), hasUnsavedChanges: true })); }, []);
  const addProduct = useCallback((product: Product) => { setState(prev => ({ ...prev, products: syncProductVolumes([...prev.products, product]), hasUnsavedChanges: true })); }, []);
  const removeProduct = useCallback((id: string) => { setState(prev => ({ ...prev, products: prev.products.filter(p => p.id !== id), hasUnsavedChanges: true })); }, []);
  const updateRoles = useCallback((roles: Role[]) => { setState(prev => ({ ...prev, roles, hasUnsavedChanges: true })); }, []);
  const addRole = useCallback((role: Role) => { setState(prev => ({ ...prev, roles: [...prev.roles, role], hasUnsavedChanges: true })); }, []);
  const removeRole = useCallback((id: string) => { setState(prev => ({ ...prev, roles: prev.roles.filter(r => r.id !== id), hasUnsavedChanges: true })); }, []);
  const updateExpenses = useCallback((expenses: Expense[]) => { setState(prev => ({ ...prev, expenses, hasUnsavedChanges: true })); }, []);
  const addExpense = useCallback((expense: Expense) => { setState(prev => ({ ...prev, expenses: [...prev.expenses, expense], hasUnsavedChanges: true })); }, []);
  const removeExpense = useCallback((id: string) => { setState(prev => ({ ...prev, expenses: prev.expenses.filter(e => e.id !== id), hasUnsavedChanges: true })); }, []);
  const updateFundingRounds = useCallback((fundingRounds: FundingRound[]) => { setState(prev => ({ ...prev, fundingRounds, hasUnsavedChanges: true })); }, []);
  const updateScenarioSettings = useCallback((settings: Partial<ScenarioSettings>) => { setState(prev => ({ ...prev, scenarioSettings: { ...prev.scenarioSettings, ...settings }, hasUnsavedChanges: true })); }, []);
  const setActiveScenario = useCallback((id: 'conservative' | 'base' | 'ambitious') => { setState(prev => ({ ...prev, activeScenarioId: id })); }, []);
  const updateScenarioConfig = useCallback((id: string, config: Partial<ScenarioConfig>) => {
    setState(prev => ({ ...prev, scenarioConfigs: { ...prev.scenarioConfigs, [id]: { ...prev.scenarioConfigs[id], ...config } }, hasUnsavedChanges: true }));
  }, []);
  const setRevenueMode = useCallback((revenueMode: RevenueMode) => { setState(prev => ({ ...prev, revenueMode, hasUnsavedChanges: true })); }, []);
  const updateGlobalRevenueConfig = useCallback((globalRevenueConfig: GlobalRevenueConfig) => { setState(prev => ({ ...prev, globalRevenueConfig, hasUnsavedChanges: true })); }, []);
  const updateClientRevenueConfig = useCallback((clientRevenueConfig: ClientRevenueConfig) => { setState(prev => ({ ...prev, clientRevenueConfig, hasUnsavedChanges: true })); }, []);
  const setOpexMode = useCallback((opexMode: 'detailed' | 'simple') => { setState(prev => ({ ...prev, opexMode, hasUnsavedChanges: true })); }, []);
  const updateSimpleOpexConfig = useCallback((config: Partial<SimpleOpexConfig>) => { setState(prev => ({ ...prev, simpleOpexConfig: { ...prev.simpleOpexConfig, ...config }, hasUnsavedChanges: true })); }, []);
  const setExcludeFundingFromTreasury = useCallback((excludeFundingFromTreasury: boolean) => { setState(prev => ({ ...prev, excludeFundingFromTreasury, hasUnsavedChanges: true })); }, []);
  const updateHistoricalData = useCallback((historicalData: HistoricalYearData[]) => { setState(prev => ({ ...prev, historicalData, hasUnsavedChanges: true })); }, []);
  const updateMonthlyTreasuryConfig = useCallback((monthlyTreasuryConfig: MonthlyTreasuryConfig) => { setState(prev => ({ ...prev, monthlyTreasuryConfig, hasUnsavedChanges: true })); }, []);
  const updateValuationConfig = useCallback((config: Partial<ValuationConfig>) => { setState(prev => ({ ...prev, valuationConfig: { ...prev.valuationConfig, ...config }, hasUnsavedChanges: true })); }, []);
  const updateRoadmapBlocks = useCallback((roadmapBlocks: Record<string, { startQ: number; durationQ: number }>) => { setState(prev => ({ ...prev, roadmapBlocks, hasUnsavedChanges: true })); }, []);
  const updateHiringSimulation = useCallback((config: Partial<HiringSimulationConfig>) => { setState(prev => ({ ...prev, hiringSimulation: { ...prev.hiringSimulation, ...config }, hasUnsavedChanges: true })); }, []);
  const updateFundingPlan = useCallback((config: Partial<FundingPlanConfig>) => { setState(prev => ({ ...prev, fundingPlan: { ...prev.fundingPlan, ...config }, hasUnsavedChanges: true })); }, []);
  const updateFinancingOptions = useCallback((options: Partial<FinancingOptions>) => { setState(prev => ({ ...prev, financingOptions: { ...(prev.financingOptions ?? { equity: true, bankLoan: false }), ...options }, hasUnsavedChanges: true })); }, []);
  const updateProductScenarios = useCallback((productScenarios: ProductScenario[]) => { setState(prev => ({ ...prev, productScenarios, hasUnsavedChanges: true })); }, []);
  const updateBankLoans = useCallback((bankLoans: LoanConfig[]) => { setState(prev => ({ ...prev, bankLoans, hasUnsavedChanges: true })); }, []);
  const updateIncomeStatementConfig = useCallback((config: Partial<IncomeStatementConfig>) => { setState(prev => ({ ...prev, incomeStatementConfig: { ...prev.incomeStatementConfig, ...config }, hasUnsavedChanges: true })); }, []);
  const updateProductCategories = useCallback((productCategories: ProductPlanCategory[]) => { setState(prev => ({ ...prev, productCategories, hasUnsavedChanges: true })); }, []);
  const updateTransportConfig = useCallback((mode: RevenueMode, config: Partial<TransportModeConfig>) => {
    setState(prev => ({
      ...prev,
      transportConfig: { ...prev.transportConfig, [mode]: { ...prev.transportConfig[mode], ...config } },
      hasUnsavedChanges: true,
    }));
  }, []);

  const applyTabData = useCallback((partial: Partial<FinancialState>) => { setState(prev => ({ ...prev, ...partial, ...(partial.products ? { products: syncProductVolumes(partial.products) } : {}), hasUnsavedChanges: true })); }, []);

  const setActiveTabSave = useCallback((tabKey: SavedTabKey, save: ActiveTabSave | null) => {
    setState(prev => {
      const activeTabSaves = { ...prev.activeTabSaves };
      if (save) activeTabSaves[tabKey] = save;
      else delete activeTabSaves[tabKey];
      const next = { ...prev, activeTabSaves, hasUnsavedChanges: true };
      localStorage.setItem(STATE_KEY, JSON.stringify(next));
      return next;
    });
  }, []);

  const persistLocal = useCallback(() => {
    localStorage.setItem(STATE_KEY, JSON.stringify(state));
  }, [state]);

  const saveAll = useCallback(async () => {
    try {
      const toSave = { ...state, hasUnsavedChanges: false, lastSaved: new Date().toISOString() };
      localStorage.setItem(STATE_KEY, JSON.stringify(toSave));
      setState(toSave);

      // Save to Supabase if logged in
      if (user) {
        const { hasUnsavedChanges: _, ...stateForCloud } = toSave;
        await supabase
          .from('financial_scenarios')
          .upsert({ user_id: user.id, state_data: stateForCloud as any, updated_at: new Date().toISOString() }, { onConflict: 'user_id' });
      }

      toast({ title: 'Données sauvegardées', description: user ? 'Sauvegardé en local et dans le cloud.' : 'Sauvegardé en local.' });
    } catch {
      toast({ title: 'Erreur de sauvegarde', variant: 'destructive' });
    }
  }, [state, user]);

  const computed = useMemo<ComputedValues>(() => {
    const { products, roles, expenses, fundingRounds, scenarioSettings, scenarioConfigs, activeScenarioId, opexMode, simpleOpexConfig, excludeFundingFromTreasury, monthlyTreasuryConfig } = state;
    const { startYear, durationYears, initialCash } = scenarioSettings;
    const config = scenarioConfigs[activeScenarioId];
    const years = Array.from({ length: durationYears }, (_, i) => startYear + i);

    const totalDevCost = products.reduce((sum, p) => sum + p.devCost, 0);

    const revenueByYear = years.map((year, i) => {
      if (state.revenueMode === 'by-channel-global') {
        const revenue = calculateGlobalRevenue(state.globalRevenueConfig, year);
        const cogs = calculateGlobalCogs(state.globalRevenueConfig, year);
        return { year, revenue, cogs };
      }
      if (state.revenueMode === 'by-client') {
        const cfg = state.clientRevenueConfig || { entries: [], growthRate: 0.15, marginRate: 0.5, marginB2C: 0.6, marginByCategory: {} };
        const baseYear = startYear;
        // baseRevenue = CA N-1, so growth applies from year 1 (startYear = N-1 + 1)
        let totalRevenue = 0;
        let totalCogs = 0;
        cfg.entries.forEach(e => {
          let rev: number;
          if (e.revenueByYear && e.revenueByYear[year] !== undefined && e.revenueByYear[year] !== null) {
            rev = e.revenueByYear[year];
          } else {
            const growth = e.individualGrowthRate !== null && e.individualGrowthRate !== undefined ? e.individualGrowthRate : cfg.growthRate;
            const elapsed = year - baseYear + 1;
            rev = e.baseRevenue * Math.pow(1 + growth, elapsed);
          }
          // Determine margin: B2C > category > default
          let margin = cfg.marginRate;
          if (e.channel === 'B2C') {
            margin = cfg.marginB2C ?? cfg.marginRate;
          } else if (e.categoryId && cfg.marginByCategory?.[e.categoryId] !== undefined) {
            margin = cfg.marginByCategory[e.categoryId];
          }
          totalRevenue += rev;
          totalCogs += rev * (1 - margin);
        });
        return { year, revenue: totalRevenue, cogs: totalCogs };
      }
      let revenue = 0, cogs = 0;
      products.forEach(p => {
        if (year < p.launchYear) return;
        if (p.volumesByChannel) {
          const volB2C = Math.round((p.volumesByChannel.B2C[year] || 0) * (1 + config.volumeAdjustment));
          const volB2B = Math.round((p.volumesByChannel.B2B[year] || 0) * (1 + config.volumeAdjustment));
          const volOEM = Math.round((p.volumesByChannel.OEM[year] || 0) * (1 + config.volumeAdjustment));
          const pr = channelPrices(p, year);
          revenue += (volB2C * pr.B2C + volB2B * pr.B2B + volOEM * pr.OEM) * (1 + config.priceAdjustment);
          cogs += (volB2C + volB2B + volOEM) * unitCostAt(p, year);
        } else {
          const vol = Math.round((p.volumesByYear[year] || 0) * (1 + config.volumeAdjustment));
          revenue += vol * channelPrices(p, year).B2C * (1 + config.priceAdjustment);
          cogs += vol * unitCostAt(p, year);
        }
      });
      return { year, revenue, cogs };
    });

    // Transport & expédition : % du CA ou fixe (optionnellement indexé sur la croissance du CA)
    const tCfg = state.transportConfig?.[state.revenueMode] || defaultTransportModeConfig;
    const baseYearRevenue = revenueByYear[0]?.revenue || 0;
    const transportByYear = revenueByYear.map(({ year, revenue }) => {
      if (!tCfg.enabled) return { year, transport: 0 };
      if (tCfg.type === 'percent') return { year, transport: revenue * (tCfg.percent || 0) };
      let amount = tCfg.fixedAmount || 0;
      if (tCfg.indexedToRevenue && baseYearRevenue > 0) amount *= revenue / baseYearRevenue;
      return { year, transport: amount };
    });

    const payrollByYear = years.map(year => {
      const active = roles.filter(r => r.startYear <= year);
      return { year, payroll: active.reduce((s, r) => s + r.annualCostLoaded, 0), headcount: active.length };
    });

    const opexByYear = years.map((year, i) => {
      let opex = 0;
      const byCategory: Record<string, number> = {};
      if (opexMode === 'simple') {
        const strategicTotal = (simpleOpexConfig.strategicOpex || []).reduce((s, l) => s + l.amount, 0);
        opex = (simpleOpexConfig.baseAmount + strategicTotal) * Math.pow(1 + simpleOpexConfig.growthRate, i);
      } else {
        expenses.forEach(e => {
          if (e.startYear > year) return;
          let cost = e.baseAnnualCost;
          const elapsed = year - e.startYear;
          if (e.evolutionType === 'growth_rate') cost *= Math.pow(1 + (e.growthRate || 0), elapsed);
          else if (e.evolutionType === 'linked_to_revenue') cost = (revenueByYear[i]?.revenue || 0) * (e.revenueRatio || 0);
          else if (e.evolutionType === 'step') { const s = e.steps?.filter(s => s.year <= year).pop(); if (s) cost = s.newAnnualCost; }
          cost *= (1 + config.opexAdjustment);
          opex += cost;
          byCategory[e.category] = (byCategory[e.category] || 0) + cost;
        });
      }
      // Add product OPEX R&D and Marketing (one-shot on launch year)
      let productOpexRD = 0;
      let productOpexMarketing = 0;
      products.forEach(p => {
        if (p.launchYear === year) {
          productOpexRD += (p.opexRD || 0);
          productOpexMarketing += (p.opexMarketing || 0);
        }
      });
      if (productOpexRD > 0) {
        opex += productOpexRD;
        byCategory['R&D'] = (byCategory['R&D'] || 0) + productOpexRD;
      }
      if (productOpexMarketing > 0) {
        opex += productOpexMarketing;
        byCategory['Sales & Marketing'] = (byCategory['Sales & Marketing'] || 0) + productOpexMarketing;
      }
      return { year, opex, byCategory };
    });

    const capexByYear = years.map(year => ({
      year,
      capex: products.filter(p => p.launchYear === year).reduce((s, p) => s + p.devCost, 0),
      depreciation: calculateDepreciation(products, year),
    }));

    const currentYear = startYear;
    const totalHeadcount = roles.filter(r => r.startYear <= currentYear).length;
    const currentPayroll = roles.filter(r => r.startYear <= currentYear).reduce((s, r) => s + r.annualCostLoaded, 0);

    const roundsWithQuarter = fundingRounds.map(r => ({ ...r, quarter: r.quarter || 'Q1' as const }));
    const effectiveRounds = excludeFundingFromTreasury ? [] : roundsWithQuarter;
    const treasuryProjection = calculateTreasuryProjection(
      products, roles, expenses, effectiveRounds, initialCash, startYear, durationYears, config, opexMode, simpleOpexConfig
    );

    // Monthly treasury
    const annualRevenue: Record<number, number> = {};
    const annualCogs: Record<number, number> = {};
    const annualPayroll: Record<number, number> = {};
    const annualOpex: Record<number, number> = {};
    revenueByYear.forEach(r => { annualRevenue[r.year] = r.revenue; annualCogs[r.year] = r.cogs; });
    payrollByYear.forEach(p => { annualPayroll[p.year] = p.payroll; });
    opexByYear.forEach(o => { annualOpex[o.year] = o.opex; });

    // Merge funding plan entries as FundingRounds so they appear in fundingInjection & totalFundingRaised
    const fundingPlan = state.fundingPlan;
    let allFundingRounds = [...roundsWithQuarter];
    if (fundingPlan?.enabled && fundingPlan.entries.length > 0) {
      fundingPlan.entries.forEach(entry => {
        Object.entries(entry.amountsByYear).forEach(([yearStr, amount]) => {
          if (amount > 0) {
            allFundingRounds.push({
              id: `fp-${entry.id}-${yearStr}`,
              name: entry.label,
              amount,
              preMoneyValuation: 0,
              year: Number(yearStr),
              quarter: 'Q1' as const,
            });
          }
        });
      });
    }
    const financing = state.financingOptions ?? { equity: true, bankLoan: false };
    const excludeEquity = excludeFundingFromTreasury || !financing.equity;
    const effectiveAllRounds = excludeEquity ? [] : allFundingRounds;
    const bankLoans = financing.bankLoan ? (state.bankLoans ?? []).map(l => ({ ...l, disbursedInPlan: true })) : [];
    const effectiveTreasuryConfig = bankLoans.length
      ? { ...monthlyTreasuryConfig, loans: [...(monthlyTreasuryConfig.loans ?? []), ...bankLoans] }
      : monthlyTreasuryConfig;

    const monthlyTreasuryProjection = calculateMonthlyTreasuryProjection(
      effectiveTreasuryConfig,
      { annualRevenue, annualCogs, annualPayroll, annualOpex },
      effectiveAllRounds,
      initialCash,
      startYear,
      durationYears,
      excludeEquity
    );

    return { totalDevCost, revenueByYear, transportByYear, payrollByYear, opexByYear, capexByYear, totalHeadcount, currentPayroll, treasuryProjection, monthlyTreasuryProjection };
  }, [state]);

  return (
    <FinancialContext.Provider value={{
      state, computed,
      updateProducts, addProduct, removeProduct,
      updateRoles, addRole, removeRole,
      updateExpenses, addExpense, removeExpense,
      updateFundingRounds, updateScenarioSettings,
      setActiveScenario, updateScenarioConfig,
      setRevenueMode, updateGlobalRevenueConfig, updateClientRevenueConfig,
      setOpexMode, updateSimpleOpexConfig,
      setExcludeFundingFromTreasury, updateHistoricalData,
      updateMonthlyTreasuryConfig,
      updateValuationConfig,
      updateRoadmapBlocks,
      updateHiringSimulation,
      updateFundingPlan,
      updateIncomeStatementConfig,
      updateFinancingOptions,
      updateBankLoans,
      updateProductScenarios,
      updateProductCategories,
      updateTransportConfig,
      applyTabData,
      setActiveTabSave,
      persistLocal,
      saveAll,
    }}>
      {children}
    </FinancialContext.Provider>
  );
}

export function useFinancial() {
  const context = useContext(FinancialContext);
  if (!context) throw new Error('useFinancial must be used within FinancialProvider');
  return context;
}
