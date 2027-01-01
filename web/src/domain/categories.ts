import { checkName } from './privacy.ts';
import { similarity, words } from './text.ts';

export interface Group {
  id: string;
  name: string;
  hidden?: boolean;
}

export interface Category {
  id: string;
  groupId: string;
  name: string;
  type: 'expense' | 'income';
  hidden?: boolean;
  /** Old entries keep this ID and are counted under the other category. */
  mergedInto?: string;
}

/** IDs the rules refer to directly. */
export const BUILT_IN = {
  needs: 'needs',
  fees: 'money.fees',
  forex: 'money.forex',
  loanInterest: 'money.loan_interest',
  interestIncome: 'income.interest',
} as const;

const STARTER: Record<string, readonly [name: string, categories: Record<string, string>]> = {
  home: ['Home', { rent: 'Rent', maintenance: 'Maintenance', help: 'Household help', repairs: 'Repairs', furniture: 'Furniture & appliances' }],
  utilities: ['Utilities', { electricity: 'Electricity', water: 'Water', gas: 'Cooking gas', internet: 'Internet', mobile: 'Mobile' }],
  food: ['Food', { groceries: 'Groceries', dining: 'Dining out', delivery: 'Food delivery', coffee: 'Coffee & snacks' }],
  transport: ['Transport', { fuel: 'Fuel', ev: 'EV charging', cabs: 'Cabs', transit: 'Public transit', parking: 'Parking & tolls', service: 'Vehicle service' }],
  tech: ['Tech', { devices: 'Devices', accessories: 'Accessories', repairs: 'Repairs & protection', smart_home: 'Smart home', hobby: 'Hobby electronics' }],
  digital: ['Digital', { streaming: 'Streaming', software: 'Software & apps', cloud: 'Cloud & storage', ai: 'AI tools', hosting: 'Domains & hosting', games: 'Games' }],
  work: ['Work & learning', { courses: 'Courses', books: 'Books', certifications: 'Certifications', office: 'Home office', professional: 'Professional fees' }],
  health: ['Health', { doctor: 'Doctor', medicine: 'Medicine', tests: 'Tests', fitness: 'Fitness', mental: 'Mental wellness' }],
  family: ['Family', { childcare: 'Childcare', school: 'School', parents: 'Parents', pets: 'Pets' }],
  personal: ['Personal', { clothing: 'Clothing', grooming: 'Grooming', gifts: 'Gifts', donations: 'Donations' }],
  leisure: ['Leisure', { events: 'Movies & events', hobbies: 'Hobbies', sports: 'Sports' }],
  travel: ['Travel', { tickets: 'Flights & trains', hotels: 'Hotels', visa: 'Visa & documents', trip: 'Trip spending' }],
  money: ['Money', { insurance: 'Insurance', loan_interest: 'Loan interest', fees: 'Bank & card fees', forex: 'Forex charges', taxes: 'Taxes' }],
  income: ['Income', {
    salary: 'Salary', bonus: 'Bonus', stock: 'Stock compensation', interest: 'Interest', dividend: 'Dividend',
    rental: 'Rental', freelance: 'Freelance', gift: 'Gift', cashback: 'Cashback & rewards', other: 'Other income',
  }],
};

export interface CategoryData {
  groups: readonly Group[];
  categories: readonly Category[];
}

/** Starter IDs are the same on every device; ones people add are random. */
export function starterCategories(): CategoryData {
  const groups: Group[] = Object.entries(STARTER).map(([id, [name]]) => ({ id, name }));
  const categories: Category[] = Object.entries(STARTER).flatMap(([groupId, [, list]]) =>
    Object.entries(list).map(([key, name]): Category => ({
      id: `${groupId}.${key}`, groupId, name, type: groupId === 'income' ? 'income' : 'expense',
    })));
  groups.push({ id: BUILT_IN.needs, name: 'Needs category' });
  categories.push({ id: BUILT_IN.needs, groupId: BUILT_IN.needs, name: 'Needs category', type: 'expense' });
  return { groups, categories };
}

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
/** The rules post to these, so they can be renamed but not hidden or merged away. */
const FIXED = new Set<string>(Object.values(BUILT_IN));

/** A read-only view. Every change returns a new book. */
export class CategoryBook {
  readonly groups: readonly Group[];
  readonly categories: readonly Category[];
  readonly #byId: Map<string, Category>;

  constructor(data: CategoryData = starterCategories()) {
    this.groups = data.groups;
    this.categories = data.categories;
    this.#byId = new Map(data.categories.map((c) => [c.id, c]));
  }

  /** Follows merges. If two devices merged A→B and B→A, both settle on the same one. */
  resolve(id: string): string {
    const path = [id];
    for (;;) {
      const next = this.#byId.get(path.at(-1)!)?.mergedInto;
      if (!next) return path.at(-1)!;
      const loop = path.indexOf(next);
      if (loop >= 0) return path.slice(loop).sort()[0]!;
      path.push(next);
    }
  }

  find = (id: string): Category | undefined => this.#byId.get(this.resolve(id));

  label(id: string): string {
    const category = this.find(id);
    const group = this.groups.find((g) => g.id === category?.groupId);
    if (!category || !group || category.id === BUILT_IN.needs) return 'Needs category';
    return `${group.name} › ${category.name}`;
  }

  /** What to offer when choosing. */
  choices(type: Category['type']): Category[] {
    const hidden = new Set(this.groups.filter((g) => g.hidden).map((g) => g.id));
    return this.categories.filter((c) => c.type === type && !c.hidden && !this.#gone(c) && !hidden.has(c.groupId));
  }

  /** Close names, offered as "did you mean". Never used without asking. */
  similar(name: string): Category[] {
    const key = words(name).join(' ');
    return this.categories.filter((c) => !this.#gone(c) && c.id !== BUILT_IN.needs && similarity(words(c.name).join(' '), key) >= 75);
  }

  addGroup(name: string, id: string): CategoryBook {
    const clean = checkName(name, 40);
    if (this.groups.some((g) => sameName(g.name, clean))) throw new Error(`${clean} already exists.`);
    return this.#with({ groups: [...this.groups, { id, name: clean }] });
  }

  addCategory(groupId: string, name: string, id: string): CategoryBook {
    const group = this.groups.find((g) => g.id === groupId);
    if (!group || groupId === BUILT_IN.needs) throw new Error('Choose a group.');
    const clean = this.#freeName(groupId, name);
    return this.#with({ categories: [...this.categories, { id, groupId, name: clean, type: groupId === 'income' ? 'income' : 'expense' }] });
  }

  renameGroup(id: string, name: string): CategoryBook {
    const clean = checkName(name, 40);
    if (this.groups.some((g) => g.id !== id && sameName(g.name, clean))) throw new Error(`${clean} already exists.`);
    return this.#with({ groups: this.groups.map((g) => (g.id === id ? { ...g, name: clean } : g)) });
  }

  rename(id: string, name: string): CategoryBook {
    const category = this.#need(id);
    return this.#change(id, { name: this.#freeName(category.groupId, name, id) });
  }

  move(id: string, groupId: string): CategoryBook {
    const category = this.#need(id);
    if (id === BUILT_IN.needs || groupId === BUILT_IN.needs || !this.groups.some((g) => g.id === groupId)) throw new Error('Choose a group.');
    if ((groupId === 'income') !== (category.type === 'income')) throw new Error('Income and spending categories stay separate.');
    this.#freeName(groupId, category.name, id);
    return this.#change(id, { groupId });
  }

  setHidden(id: string, hidden: boolean): CategoryBook {
    if (hidden && FIXED.has(id)) throw new Error('The app uses this category, so it stays visible.');
    this.#need(id);
    return this.#change(id, { hidden });
  }

  merge(id: string, into: string): CategoryBook {
    if (FIXED.has(id)) throw new Error('The app uses this category. Merge the other one into it instead.');
    const from = this.#need(id);
    const target = this.find(into);
    if (!target || target.id === BUILT_IN.needs) throw new Error('Choose a category to merge into.');
    if (target.id === id) throw new Error('Choose two different categories.');
    if (target.type !== from.type) throw new Error('Income and spending categories stay separate.');
    return this.#change(id, { mergedInto: target.id });
  }

  /** Merged into another. In a loop of merges, the one they settle on stays. */
  #gone = (category: Category): boolean => this.resolve(category.id) !== category.id;

  #need(id: string): Category {
    const category = this.#byId.get(id);
    if (!category || this.#gone(category)) throw new Error('Category not found.');
    return category;
  }

  #freeName(groupId: string, name: string, except?: string): string {
    const clean = checkName(name, 40);
    const taken = this.categories.some((c) => c.groupId === groupId && c.id !== except && !this.#gone(c) && sameName(c.name, clean));
    if (taken) throw new Error(`${clean} already exists in this group.`);
    return clean;
  }

  #change(id: string, change: Partial<Category>): CategoryBook {
    return this.#with({ categories: this.categories.map((c) => (c.id === id ? { ...c, ...change } : c)) });
  }

  #with(change: Partial<CategoryData>): CategoryBook {
    return new CategoryBook({ groups: this.groups, categories: this.categories, ...change });
  }
}
