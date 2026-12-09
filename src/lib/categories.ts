import type { CategoryId, Overrides, Txn } from "./types";

export interface Category { id: CategoryId; name: string; subs: string[]; excluded?: boolean }

export const CATS: Category[] = [
  { id: "groceries", name: "Groceries", subs: ["Supermarket", "Bulk & warehouse", "Specialty"] },
  { id: "leisure", name: "Leisure", subs: ["Dining out", "Coffee & snacks", "Food delivery", "Entertainment", "Streaming & apps", "Books & hobbies"] },
  { id: "travel", name: "Travel", subs: ["Leisure", "Work"] },
  { id: "clothing", name: "Clothing", subs: ["Casual", "Formal & office"] },
  { id: "beauty", name: "Personal beauty", subs: ["Cosmetics & skincare", "Hair & nails"] },
  { id: "wellness", name: "Wellness", subs: ["Gym & fitness", "Yoga & classes", "Spa & massage"] },
  { id: "education", name: "Education", subs: ["Courses & tuition", "Books & supplies"] },
  { id: "medicine", name: "Medicine", subs: ["Pharmacy", "Dental & clinic"] },
  { id: "transport", name: "Transport", subs: ["Fuel", "Rideshare & taxi", "Transit", "Parking"] },
  { id: "home", name: "Home & bills", subs: ["Rent & mortgage", "Utilities", "Phone & internet", "Bank fees"] },
  { id: "other", name: "Other", subs: ["General shopping", "e-Transfers & cash", "Uncategorized"] },
  { id: "transfer", name: "Not counted as spending", subs: ["Card payments", "Income & deposits"], excluded: true },
];
export const CAT = Object.fromEntries(CATS.map((c) => [c.id, c])) as Record<CategoryId, Category>;
export const SPEND = CATS.filter((c) => !c.excluded);
/** Every valid "cat|Sub" option, used for overrides and for Claude's answers. */
export const OPTIONS = CATS.flatMap((c) => c.subs.map((s) => `${c.id}|${s}`));

type Rule = [RegExp, CategoryId, string];
const R = (re: string, cat: CategoryId, sub: string): Rule => [new RegExp(re, "i"), cat, sub];
export const RULES: Rule[] = [
 R('PAYMENT.{0,4}THANK|PAIEMENT|AUTOPAY|AUTO-PAY|(ONLINE|INTERNET|MOBILE|BANKING|BILL) ?PAYMENT.*(VISA|MASTERCARD|MC|AMEX|CARD)|CREDIT CARD PAYMENT|^PAYMENT$|^PAYMENT RECEIVED|TRANSFER (TO|FROM)|TFR-(TO|FR)','transfer','Card payments'),
 R('PAYROLL|DIRECT DEP|\\bPAY DEPOSIT|GST ?CREDIT|CANADA CHILD|CRA |INTEREST (EARNED|PAID)|CASH ?BACK REWARD|E-TRANSFER (RECEIVED|DEPOSIT)|DEPOSIT\\b','transfer','Income & deposits'),
 R('AIR CANADA|WESTJET|PORTER AIR|FLAIR|AIR TRANSAT|SUNWING|MARRIOTT|HILTON|HYATT|FAIRMONT|SHERATON|BEST WESTERN|HOLIDAY INN|AIRBNB|EXPEDIA|BOOKING\\.COM|HOTELS?\\.COM|VIA RAIL|\\bHOTEL\\b|\\bINN\\b|ENTERPRISE RENT|BUDGET RENT|HERTZ|AVIS\\b|\\bYYZ\\b|AIRPORT','travel','Leisure'),
 R('SKIP ?THE ?DISHES|DOORDASH|UBER ?\\*?EATS|FANTUAN','leisure','Food delivery'),
 R('UBER|LYFT|TAXI|BECK TAXI|\\bCAB\\b','transport','Rideshare & taxi'),
 R('LOBLAWS|\\bMETRO\\b|NO FRILLS|SOBEYS|FOOD BASICS|FRESHCO|ZEHRS|SAFEWAY|SAVE.?ON.?FOODS|\\bIGA\\b|PROVIGO|\\bMAXI\\b|SUPERSTORE|WALMART SUPERCENTER|T&T|FARM BOY|FORTINOS|VALU-?MART|LONGO|INSTACART|VOILA|INDEPENDENT GROCER|CO-OP FOOD|GROCER','groceries','Supermarket'),
 R('COSTCO|BULK BARN|WHOLESALE CLUB','groceries','Bulk & warehouse'),
 R('BUTCHER|BAKERY|FROMAGERIE|FISH MARKET|PUSATERI|WHOLE FOODS','groceries','Specialty'),
 R('TIM HORTONS|STARBUCKS|SECOND CUP|BALZAC|COFFEE|\\bCAFE\\b|DAVIDSTEA|DUNKIN','leisure','Coffee & snacks'),
 R('NETFLIX|SPOTIFY|DISNEY|CRAVE|PRIME VIDEO|APPLE\\.COM/BILL|YOUTUBE|AUDIBLE|PATREON|GOOGLE \\*|PLAYSTATION|XBOX|NINTENDO|STEAM','leisure','Streaming & apps'),
 R('CINEPLEX|LANDMARK CINEMA|TICKETMASTER|EVENTBRITE|THEATRE|MUSEUM|BOWL|\\bGOLF\\b','leisure','Entertainment'),
 R('THE KEG|RESTAURANT|A&W|MCDONALD|BURGER|PIZZA|SUSHI|GRILL|EARLS|CACTUS CLUB|SWISS CHALET|HARVEY|SUBWAY|CHIPOTLE|MARY BROWN|POPEYES|WENDY|BAR & |PUB\\b|TACO|PHO\\b|RAMEN|KITCHEN|BISTRO|DINER|SHAWARMA','leisure','Dining out'),
 R('INDIGO|CHAPTERS|MICHAELS|\\bHOBBY','leisure','Books & hobbies'),
 R('UDEMY|COURSERA|MASTERCLASS|UNIVERSITY|COLLEGE|TUITION|DUOLINGO|LINKEDIN LEARN|EDX|SKILLSHARE|SCHOOL','education','Courses & tuition'),
 R('HARRY ROSEN|BANANA REPUBLIC|MOORES|CLUB MONACO|BROOKS BROTHERS|TIP TOP|HUGO BOSS|HOLT RENFREW|\\bSUIT|TAILOR|SIMONS','clothing','Formal & office'),
 R('UNIQLO|OLD NAVY|\\bGAP\\b|H&M|\\bZARA\\b|WINNERS|MARSHALLS|ROOTS|LULULEMON|ARITZIA|SPORT CHEK|AMERICAN EAGLE|ARDENE|\\bNIKE\\b|ADIDAS|MARK.?S WORK|SHEIN','clothing','Casual'),
 R('SEPHORA|MAC COSMETICS|ULTA|LUSH|\\bBEAUTY|COSMETIC|BATH & BODY','beauty','Cosmetics & skincare'),
 R('HAIR|SALON|BARBER|\\bNAIL|LASH|BROW','beauty','Hair & nails'),
 R('YOGA|PILATES|BARRE|SOULCYCLE|SPIN STUDIO|CLASSPASS','wellness','Yoga & classes'),
 R('GOODLIFE|FIT4LESS|ANYTIME FITNESS|PLANET FITNESS|\\bYMCA|ORANGETHEORY|\\bF45\\b|\\bGYM\\b|FITNESS|CLIMB','wellness','Gym & fitness'),
 R('\\bSPA\\b|MASSAGE|SCANDINAVE|\\bRMT\\b|WELLNESS','wellness','Spa & massage'),
 R('SHOPPERS DRUG|REXALL|PHARMASAVE|LONDON DRUGS|JEAN COUTU|UNIPRIX|PHARMAPRIX|PHARMAC|GUARDIAN|\\bIDA\\b|DRUG MART','medicine','Pharmacy'),
 R('DENTAL|DENTIST|CLINIC|MEDICAL|OPTOM|PHYSIO|CHIRO|HOSPITAL|LIFELABS|DYNACARE','medicine','Dental & clinic'),
 R('PETRO-?CANADA|\\bESSO\\b|\\bSHELL\\b|PIONEER|ULTRAMAR|HUSKY|GAS BAR|FUEL|CIRCLE K|CHEVRON|MOBIL','transport','Fuel'),
 R('PRESTO|\\bTTC\\b|COMPASS|OC TRANSPO|\\bSTM\\b|GO TRANSIT|TRANSLINK|METROLINX|TRANSIT','transport','Transit'),
 R('IMPARK|GREEN P|HONK|PARKING|INDIGO PARK|PRECISE PARK','transport','Parking'),
 R('\\bRENT\\b|MORTGAGE|PROPERTY M|CONDO FEE','home','Rent & mortgage'),
 R('HYDRO|ENBRIDGE|FORTIS|ENMAX|EPCOR|ATCO|WATER|UTILIT|ALECTRA','home','Utilities'),
 R('ROGERS|\\bBELL\\b|TELUS|\\bFIDO\\b|KOODO|VIRGIN PLUS|FREEDOM MOBILE|\\bSHAW\\b|VIDEOTRON|PUBLIC MOBILE|CHATR|STARLINK','home','Phone & internet'),
 R('\\bFEE\\b|FEES|INTEREST CHARGE|SERVICE CHARGE|OVERDRAFT|ANNUAL FEE|NSF','home','Bank fees'),
 R('E-TRANSFER|ETRANSFER|\\bABM\\b|\\bATM\\b|WITHDRAWAL','other','e-Transfers & cash'),
 R('AMAZON|DOLLARAMA|WALMART|CANADIAN TIRE|BEST BUY|IKEA|HOME DEPOT|STAPLES|HOMESENSE|LOWE|RONA|GIANT TIGER|EBAY|ETSY','other','General shopping')];

export const PLACES = new Set('TORONTO MONTREAL VANCOUVER CALGARY OTTAWA EDMONTON WINNIPEG MISSISSAUGA ETOBICOKE BRAMPTON MARKHAM HAMILTON LONDON KITCHENER WATERLOO VICTORIA HALIFAX QUEBEC REGINA SASKATOON BURNABY SURREY RICHMOND LAVAL GATINEAU OAKVILLE BURLINGTON SCARBOROUGH NORTH YORK YORKDALE SHERWAY EATON CENTRE DOWNTOWN STOCKHOLM DUBLIN SAN FRANCISCO SEATTLE NEW USA BLUE MTN ON BC AB QC MB SK NS NB NL PE CA'.split(' '));

const STRIP_PREFIX = /^(POS PURCHASE|POS|PRE-AUTH|PURCHASE|RETURN|REFUND|DEBIT CARD PURCHASE|ACHAT)\s+/;

/** Turn a statement description into a short merchant key: "LOBLAWS #1032 TORONTO ON" -> "LOBLAWS". */
export function keyOf(d: string): string {
  const words = d.toUpperCase()
    .replace(STRIP_PREFIX, "")
    .replace(/#\s*\w+/g, " ")
    .replace(/\b[\w-]*\d[\w-]*\b/g, " ")
    .replace(/[*]+/g, " ")
    .replace(/\.(COM|CA)\b/g, " ")
    .replace(/\/\S*/g, " ")
    .replace(/\s[-–]+(?=\s|$)/g, " ")
    .split(/\s+/).filter(Boolean);
  const out: string[] = [];
  for (const w of words) {
    if (PLACES.has(w) && out.length) break;
    out.push(w);
    if (out.length === 3) break;
  }
  return out.join(" ") || d.toUpperCase();
}

export const nice = (k: string) => k.toLowerCase().replace(/(^|[\s/.&-])\w/g, (c) => c.toUpperCase());

export function categorize(t: Pick<Txn, "key" | "desc" | "amount">, overrides: Overrides = {}): Pick<Txn, "cat" | "sub" | "src"> {
  const o = overrides[t.key];
  if (o) {
    const [c, s] = o.split("|") as [CategoryId, string];
    if (CAT[c]) return { cat: c, sub: s, src: "you" };
  }
  const d = t.desc.replace(/^(RETURN|REFUND)\s+/i, "");
  for (const [re, c, s] of RULES) if (re.test(d)) return { cat: c, sub: s, src: "rule" };
  return t.amount < 0
    ? { cat: "transfer", sub: "Income & deposits", src: "none" }
    : { cat: "other", sub: "Uncategorized", src: "none" };
}
