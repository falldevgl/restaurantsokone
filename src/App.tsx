import { ChangeEvent, FormEvent, MouseEvent as ReactMouseEvent, useEffect, useMemo, useRef, useState } from "react";
import { AnalyticsLineChart, type AnalyticsLineSeries } from "./AnalyticsLineChart";
import { getRestaurantPublicPath } from "./lib/restaurant-url";
import { QRCodeSVG } from "qrcode.react";
import {
  Activity,
  ArrowUpRight,
  BarChart3,
  Beef,
  CalendarDays,
  Check,
  ChevronDown,
  Copy,
  CircleHelp,
  CircleDollarSign,
  ClipboardList,
  Download,
  Drumstick,
  Eye,
  Fish,
  Heart,
  History,
  Home,
  ImagePlus,
  LayoutDashboard,
  LogIn,
  LogOut,
  MapPin,
  Menu,
  MessageCircle,
  Minus,
  Pencil,
  Phone,
  Plus,
  Printer,
  QrCode,
  Search,
  Settings,
  ShieldCheck,
  Star,
  Store,
  ShoppingBag,
  TrendingUp,
  Truck,
  Trash2,
  Utensils,
  UserRound,
  WalletCards,
  X,
} from "lucide-react";
import { supabase } from "./lib/supabase";

type PhoneOperator = "wave" | "orange_money";
type RestaurantPhoneEntry = {
  number: string;
  operator: PhoneOperator;
};
type SubscriptionPlan = "visibility" | "success" | "leader";
type PublicAnalyticsPageKey = "home" | "restaurant_menu" | "order_tracking";
type PublicPageAnalyticsRecord = {
  hour_start: string;
  page_key: PublicAnalyticsPageKey;
  restaurant_id: number;
  duration_seconds: number;
};
type RestaurantTopDishStat = {
  restaurant_id: number;
  restaurant_name: string;
  dish_id: number;
  dish_name: string;
  quantity_ordered: number;
};
const isPublicAnalyticsPageKey = (
  value: unknown,
): value is PublicAnalyticsPageKey =>
  value === "home" || value === "restaurant_menu" || value === "order_tracking";

type Restaurant = {
  id: number;
  name: string;
  phone: string;
  address: string;
  position: string;
  email: string;
  photo_url: string;
  status: "open" | "closed";
  is_suspended: boolean;
  subscription_plan?: SubscriptionPlan;
  joined: string;
};
type SiteSettings = {
  logo_data: string | null;
  home_title: string;
  home_subtitle: string;
  suspension_message: string;
  suspension_contact_numbers: string;
};
const DEFAULT_SITE_SETTINGS: SiteSettings = {
  logo_data: null,
  home_title: "les restaurants de la ville",
  home_subtitle:
    "leurs plats du jour et trouvez facilement ce que vous aimeriez manger aujourd’hui.",
  suspension_message:
    "Votre compte restaurant est suspendu. Veuillez contacter l’administration pour plus d’informations.",
  suspension_contact_numbers: "",
};
const restaurantLoadingMessages = [
  "On dresse la table… les restaurants arrivent !",
  "Le menu mijote encore quelques secondes…",
  "Nos restaurants se réveillent, même le plus rapide cherche ses clés !",
  "On vérifie les menus… pas question de vous servir une page vide !",
  "La connexion prend son temps : elle doit choisir son plat.",
];
const menuLoadingMessages = [
  "Chargement du menu…",
  "Le chef cherche où il a rangé le menu…",
  "On réveille les plats, ils faisaient la sieste…",
  "Le cuisinier goûte tout… juste pour vérifier !",
  "On met les assiettes en rang, ça va arriver…",
  "Le menu sort du four dans un instant !",
  "Même le serveur court pour vous l’apporter…",
  "Ça mijote… et votre appétit aussi ?",
  "Un dernier coup de torchon sur le menu…",
];
function useAnimatedLoadingMessage(isLoading: boolean, messages: readonly string[]) {
  const [messageIndex, setMessageIndex] = useState(0);
  const [typedMessage, setTypedMessage] = useState("");

  useEffect(() => {
    if (!isLoading) {
      setMessageIndex(0);
      setTypedMessage("");
      return;
    }

    const currentMessage = messages[messageIndex];
    if (typedMessage.length < currentMessage.length) {
      const timeoutId = window.setTimeout(() => {
        setTypedMessage(currentMessage.slice(0, typedMessage.length + 1));
      }, 34);
      return () => window.clearTimeout(timeoutId);
    }

    const timeoutId = window.setTimeout(() => {
      setMessageIndex((currentIndex) => (currentIndex + 1) % messages.length);
      setTypedMessage("");
    }, 1500);
    return () => window.clearTimeout(timeoutId);
  }, [isLoading, messageIndex, messages, typedMessage]);

  return { messageIndex, typedMessage };
}
const parseSuspensionContacts = (value: string) =>
  [...new Set(value.split(/[\n,;]+/).map((number) => number.trim()).filter(Boolean))];
const getTelephoneHref = (number: string) => number.replace(/[^\d+]/g, "");
const getRestaurantQrUrl = (restaurantId: number) =>
  `https://www.menusokone.com/?restaurant_id=${restaurantId}`;
const formatLikeCount = (count: number) =>
  new Intl.NumberFormat("en", {
    notation: "compact",
    maximumFractionDigits: 1,
  })
    .format(count)
    .replace(/k$/, "K");

const subscriptionPlans: Array<{
  id: SubscriptionPlan;
  name: string;
  price: number;
  color: string;
  description: string;
  features: string[];
}> = [
  {
    id: "visibility",
    name: "Visibilité",
    price: 0,
    color: "slate",
    description: "Accès de base pour la présence locale",
    features: ["Liste publique du restaurant", "Profil de base", "Menu visible pour les clients"],
  },
  {
    id: "success",
    name: "Succès",
    price: 5000,
    color: "green",
    description: "Mise en avant commerciale",
    features: ["Priorité dans les résultats", "Mise en avant du menu", "Suivi des performances"],
  },
  {
    id: "leader",
    name: "Leader",
    price: 10000,
    color: "gold",
    description: "Position premium du marché",
    features: ["Meilleure visibilité", "Badge premium", "Support prioritaire"],
  },
];

const subscriptionFeaturePages: Array<{ key: string; label: string }> = [
  { key: "dashboard", label: "Dashboard" },
  { key: "menu", label: "Menu" },
  { key: "orders", label: "Commandes" },
  { key: "reviews", label: "Avis" },
  { key: "expenses", label: "Dépenses" },
  { key: "debts", label: "Dettes" },
];

const subscriptionPageAccess: Record<SubscriptionPlan, string[]> = {
  visibility: ["menu"],
  success: ["dashboard", "menu", "orders", "reviews", "expenses", "debts"],
  leader: ["dashboard", "menu", "orders", "reviews", "expenses", "debts"],
};

const formatPhoneOperatorLabel = (operator: PhoneOperator) =>
  operator === "orange_money" ? "Orange Money" : "Wave";

const parsePhoneEntries = (value: string): RestaurantPhoneEntry[] => {
  if (!value) return [];

  return value
    .split(/[\\/;]+/)
    .map((entry) => entry.trim())
    .filter(Boolean)
    .map((entry) => {
      const match = entry.match(/^(.*?)(?:\s*\((Wave|Orange Money)\))?\s*$/i);
      const number = (match?.[1] ?? entry).replace(/\s+/g, " ").trim();
      const operatorLabel = (match?.[2] ?? "Wave").trim();
      const operator: PhoneOperator =
        operatorLabel.toLowerCase().includes("orange") ? "orange_money" : "wave";

      return { number, operator };
    });
};

const formatPhoneEntry = ({ number, operator }: RestaurantPhoneEntry) =>
  `${number} (${formatPhoneOperatorLabel(operator)})`;

const getRestaurantMapUrl = (position: string, address: string) => {
  const trimmedPosition = position.trim();
  if (/^https?:\/\/\S+$/i.test(trimmedPosition)) return trimmedPosition;

  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    trimmedPosition || address,
  )}`;
};

type FormValues = Omit<Restaurant, "id" | "status" | "is_suspended" | "joined">;
type RestaurantFormValues = FormValues & { password: string };
const emptyForm: RestaurantFormValues = {
  name: "",
  phone: "",
  address: "",
  position: "",
  email: "",
  photo_url: "",
  password: "",
};
type Dish = {
  id: number;
  menuId?: number;
  name: string;
  description: string;
  price: number;
  photo_url?: string;
  available: boolean;
  today: boolean;
};
type AdminMenuDish = Dish & {
  restaurantId: number;
  restaurantName: string;
};
type CartItem = Dish & { quantity: number };
type RestaurantOrder = {
  id: number;
  customer_name: string;
  customer_phone: string;
  delivery_address: string | null;
  delivery_fee: number;
  notes: string | null;
  payment_method: "wave" | "sur_place" | "mobile";
  status: string;
  total_amount: number;
  rating: number | null;
  review: string | null;
  created_at: string;
};
type RestaurantExpense = {
  id: number;
  category: string;
  amount: number;
  expense_date: string;
  description: string | null;
  created_at: string;
};
type RestaurantDebt = {
  id: number;
  creditor: string;
  amount: number;
  description: string | null;
  debt_date: string;
  paid_at: string | null;
  debt_type: "Je dois" | "On me doit";
  status: "À payer" | "Payée";
  created_at: string;
};
type RestaurantReview = {
  id: number;
  customer_name: string;
  dish_name: string;
  rating: number;
  review: string | null;
  created_at: string;
};
type AdminOrder = {
  id: number;
  restaurant_id: number;
  customer_name: string;
  status: string;
  rating: number | null;
  review: string | null;
  total_amount: number;
  created_at: string;
};
const orderStatuses = [
  "En attente",
  "Confirmée",
  "En préparation",
  "Prête",
  "Livrée",
  "Annulée",
] as const;
const orderProgressStatuses = orderStatuses.filter((status) => status !== "Annulée");
const trackingStatusMessages: Record<string, string> = {
  "En attente": "Le restaurant a reçu votre commande. Il va la vérifier.",
  Confirmée: "Le restaurant a accepté votre commande.",
  "En préparation": "Le restaurant prépare vos plats.",
  Prête: "Votre commande est prête. Le restaurant finalise la remise.",
  Livrée: "Votre commande est terminée. Bon appétit !",
  Annulée: "Cette commande a été annulée. Contactez le restaurant si vous avez des questions.",
};
const ADMIN_EMAIL = "lamine180903@gmail.com";
const ADMIN_PASSWORD = "Lamine180903";
const RESTAURANT_CREDENTIALS_KEY = "sokone-restaurant-credentials";
const RESTAURANTS_CACHE_KEY = "sokone-restaurants-cache-v1";
const PUBLIC_LIKE_VISITOR_ID_KEY = "sokone-public-like-visitor-id";
const menuIdCache = new Map<number, number>();
const createPublicLikeVisitorId = () => {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
};
const normalizeRestaurantEmail = (email: string) => email.trim().toLowerCase();
type CachedRestaurant = Omit<Restaurant, "status" | "is_suspended"> & {
  status: Restaurant["status"] | "active" | "suspended";
  is_suspended?: boolean;
};
const isCachedRestaurant = (value: unknown): value is CachedRestaurant => {
  if (typeof value !== "object" || value === null) return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record.id === "number" &&
    typeof record.name === "string" &&
    typeof record.phone === "string" &&
    typeof record.address === "string" &&
    typeof record.position === "string" &&
    typeof record.email === "string" &&
    typeof record.photo_url === "string" &&
    (record.status === "open" ||
      record.status === "closed" ||
      record.status === "active" ||
      record.status === "suspended") &&
    (record.is_suspended === undefined || typeof record.is_suspended === "boolean") &&
    typeof record.joined === "string"
  );
};
const readCachedRestaurants = (): Restaurant[] => {
  try {
    const raw = localStorage.getItem(RESTAURANTS_CACHE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed) || !parsed.every(isCachedRestaurant)) {
      console.warn("Le cache des restaurants est invalide et sera ignoré.");
      return [];
    }
    return parsed.map((restaurant) => ({
      ...restaurant,
      status:
        restaurant.status === "active"
          ? "open"
          : restaurant.status === "suspended"
            ? "closed"
            : restaurant.status,
      is_suspended: restaurant.is_suspended ?? false,
    }));
  } catch (cacheError) {
    console.warn("Impossible de lire le cache des restaurants.", cacheError);
    return [];
  }
};
const readRestaurantCredentialsFromStorage = () => {
  try {
    const raw = localStorage.getItem(RESTAURANT_CREDENTIALS_KEY);
    return raw ? (JSON.parse(raw) as Record<string, { password: string; restaurantId: number }>) : {};
  } catch {
    return {} as Record<string, { password: string; restaurantId: number }>;
  }
};

const readOptimizedImage = (file: File, maxSize = 800) => {
  if (file.size > 5 * 1024 * 1024) {
    return Promise.reject(new Error("L’image ne doit pas dépasser 5 Mo."));
  }
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const image = new Image();
      image.onload = () => {
        const scale = Math.min(1, maxSize / Math.max(image.width, image.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(image.width * scale);
        canvas.height = Math.round(image.height * scale);
        canvas.getContext("2d")?.drawImage(image, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/webp", 0.72));
      };
      image.onerror = () => reject(new Error("image invalide"));
      image.src = String(reader.result);
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
};

function LoadingIndicator({ label }: { label: string }) {
  return (
    <div className="loading-indicator" role="status" aria-live="polite">
      <span className="loading-spinner" aria-hidden="true" />
      <span>{label}</span>
    </div>
  );
}

function SiteBrandIcon({
  logoData,
  isLoading = false,
  size = 19,
}: {
  logoData: string | null;
  isLoading?: boolean;
  size?: number;
}) {
  if (isLoading) return null;
  return logoData ? (
    <img className="site-brand-logo" src={logoData} alt="" />
  ) : (
    <Store size={size} />
  );
}

function HomeBottomNav({
  onOrders,
  onLogin,
  isHidden = false,
}: {
  onOrders: () => void;
  onLogin: () => void;
  isHidden?: boolean;
}) {
  return (
    <nav
      className={`home-bottom-nav${isHidden ? " is-hidden" : ""}`}
      aria-label="Navigation principale"
      aria-hidden={isHidden || undefined}
    >
      <button
        type="button"
        className="home-bottom-nav-button"
        onClick={onOrders}
        tabIndex={isHidden ? -1 : undefined}
        aria-label="Mes commandes"
        title="Mes commandes"
      >
        <ShoppingBag size={21} />
        <span>Mes commandes</span>
      </button>
      <button
        type="button"
        className="home-bottom-nav-button"
        onClick={onLogin}
        tabIndex={isHidden ? -1 : undefined}
        aria-label="Se connecter"
        title="Se connecter"
      >
        <UserRound size={21} />
        <span>Connexion</span>
      </button>
    </nav>
  );
}

function HomeHeaderNavigation({
  activePage,
  onOrders,
  onLogin,
}: {
  activePage: "orders" | "login";
  onOrders: () => void;
  onLogin: () => void;
}) {
  return (
    <nav className="home-header-navigation" aria-label="Navigation principale">
      <button
        type="button"
        className={`home-header-navigation-button${activePage === "orders" ? " is-active" : ""}`}
        onClick={onOrders}
        aria-label="Suivre mes commandes"
        aria-current={activePage === "orders" ? "page" : undefined}
        title="Suivre mes commandes"
      >
        <ShoppingBag size={18} />
      </button>
      <button
        type="button"
        className={`home-header-navigation-button${activePage === "login" ? " is-active" : ""}`}
        onClick={onLogin}
        aria-label="Connexion"
        aria-current={activePage === "login" ? "page" : undefined}
        title="Connexion"
      >
        <UserRound size={18} />
      </button>
    </nav>
  );
}

function App() {
  const [restaurants, setRestaurants] = useState<Restaurant[]>(readCachedRestaurants);
  const [subscriptionPlanSupported, setSubscriptionPlanSupported] = useState(true);

  const [isLoading, setIsLoading] = useState(
    () => Boolean(supabase),
  );
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [homeRestaurantSearch, setHomeRestaurantSearch] = useState("");
  const [filter, setFilter] = useState<"all" | "open" | "closed">("all");
  const [modal, setModal] = useState<"add" | "edit" | "details" | null>(null);
  const [selected, setSelected] = useState<Restaurant | null>(null);
  const [form, setForm] = useState<RestaurantFormValues>(emptyForm);
  const [mobileNav, setMobileNav] = useState(false);
  const [showHome, setShowHome] = useState(true);
  const [isHomeHeaderCompact, setIsHomeHeaderCompact] = useState(false);
  const [isHomeBottomNavHidden, setIsHomeBottomNavHidden] = useState(false);
  const [publicLikeVisitorId, setPublicLikeVisitorId] = useState<string | null>(null);
  const [restaurantLikeStats, setRestaurantLikeStats] = useState<
    Record<number, { count: number; liked: boolean }>
  >({});
  const [restaurantLikeGrowth, setRestaurantLikeGrowth] = useState<
    Array<{ date: string; count: number }>
  >([]);
  const [isRestaurantLikeGrowthLoading, setIsRestaurantLikeGrowthLoading] = useState(false);
  const [restaurantLikeGrowthError, setRestaurantLikeGrowthError] = useState("");
  const [pendingRestaurantLikeIds, setPendingRestaurantLikeIds] = useState<number[]>([]);
  const [isRestaurantLikesLoading, setIsRestaurantLikesLoading] = useState(true);
  const [restaurantLikeError, setRestaurantLikeError] = useState("");
  const [likeAnimation, setLikeAnimation] = useState<{
    restaurantId: number;
    key: number;
  } | null>(null);
  const [siteSettings, setSiteSettings] = useState<SiteSettings>(DEFAULT_SITE_SETTINGS);
  const [siteSettingsDraft, setSiteSettingsDraft] = useState<SiteSettings>(DEFAULT_SITE_SETTINGS);
  const [isSiteSettingsLoading, setIsSiteSettingsLoading] = useState(Boolean(supabase));
  const [isSavingSiteSettings, setIsSavingSiteSettings] = useState(false);
  const [siteSettingsError, setSiteSettingsError] = useState("");
  const [siteSettingsMessage, setSiteSettingsMessage] = useState("");
  const [restaurantOrderDraft, setRestaurantOrderDraft] = useState<number[]>([]);
  const [isSavingRestaurantOrder, setIsSavingRestaurantOrder] = useState(false);
  const [restaurantOrderError, setRestaurantOrderError] = useState("");
  const [restaurantOrderMessage, setRestaurantOrderMessage] = useState("");
  const [restaurantOrderAnimation, setRestaurantOrderAnimation] = useState<{
    restaurantId: number;
    direction: -1 | 1;
  } | null>(null);
  const restaurantOrderItemRefs = useRef(new Map<number, HTMLLIElement>());
  const [isAuthenticated, setIsAuthenticated] = useState(
    () => sessionStorage.getItem("sokone-admin-auth") === "true",
  );
  const [showLogin, setShowLogin] = useState(false);
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [loginError, setLoginError] = useState("");
  const [restaurantCredentials, setRestaurantCredentials] = useState<
    Record<string, { password: string; restaurantId: number }>
  >(() => readRestaurantCredentialsFromStorage());
  const [currentRestaurant, setCurrentRestaurant] = useState<Restaurant | null>(
    null,
  );
  const [restaurantPhoneNumbers, setRestaurantPhoneNumbers] = useState<RestaurantPhoneEntry[]>([]);
  const [isPhoneManagerOpen, setIsPhoneManagerOpen] = useState(false);
  const [showRestaurateur, setShowRestaurateur] = useState(false);
  const [dishes, setDishes] = useState<Dish[]>([]);
  const [isDishesLoading, setIsDishesLoading] = useState(false);
  const [restaurantOrders, setRestaurantOrders] = useState<RestaurantOrder[]>([]);
  const [isOrdersLoading, setIsOrdersLoading] = useState(false);
  const [updatingOrderId, setUpdatingOrderId] = useState<number | null>(null);
  const [restaurantReviews, setRestaurantReviews] = useState<RestaurantReview[]>([]);
  const [isReviewsLoading, setIsReviewsLoading] = useState(false);
  const [adminOrders, setAdminOrders] = useState<AdminOrder[]>([]);
  const [adminMenuDishes, setAdminMenuDishes] = useState<AdminMenuDish[]>([]);
  const [isAdminMenuLoading, setIsAdminMenuLoading] = useState(false);
  const [adminMenuError, setAdminMenuError] = useState("");
  const [updatingAdminDishIds, setUpdatingAdminDishIds] = useState<number[]>([]);
  const [menuAvailabilityByRestaurant, setMenuAvailabilityByRestaurant] = useState<Record<number, boolean>>({});
  const [adminMenuStats, setAdminMenuStats] = useState({
    available: 0,
    suspended: 0,
    total: 0,
    today: 0,
  });
  const [orderHistoryOpen, setOrderHistoryOpen] = useState(false);
  const [orderHistoryStatus, setOrderHistoryStatus] = useState<"all" | "delivered" | "cancelled">("all");
  const [orderHistoryStartDate, setOrderHistoryStartDate] = useState(() => {
    const date = new Date();
    date.setDate(date.getDate() - 6);
    date.setHours(0, 0, 0, 0);
    return date.toISOString().slice(0, 10);
  });
  const [orderHistoryEndDate, setOrderHistoryEndDate] = useState(() => {
    const date = new Date();
    date.setHours(23, 59, 59, 0);
    return date.toISOString().slice(0, 10);
  });
  const [restaurantExpenses, setRestaurantExpenses] = useState<RestaurantExpense[]>([]);
  const [isExpensesLoading, setIsExpensesLoading] = useState(false);
  const [isSavingExpense, setIsSavingExpense] = useState(false);
  const [expenseHistoryOpen, setExpenseHistoryOpen] = useState(false);
  const [isExpenseHistoryFilterApplied, setIsExpenseHistoryFilterApplied] = useState(false);
  const [expenseForm, setExpenseForm] = useState({
    category: "Achats",
    amount: "",
    description: "",
  });
  const [restaurantPage, setRestaurantPage] = useState<"dashboard" | "menu" | "orders" | "reviews" | "expenses" | "debts">("dashboard");
  const [dashboardStartDate, setDashboardStartDate] = useState(() => {
    const date = new Date();
    date.setDate(date.getDate() - 6);
    date.setHours(0, 0, 0, 0);
    return date.toISOString().slice(0, 10);
  });
  const [dashboardEndDate, setDashboardEndDate] = useState(() => {
    const date = new Date();
    date.setHours(23, 59, 59, 0);
    return date.toISOString().slice(0, 10);
  });
  const [isDashboardFilterOpen, setIsDashboardFilterOpen] = useState(false);
  const [reviewsStartDate, setReviewsStartDate] = useState(() => {
    const date = new Date();
    date.setDate(date.getDate() - 29);
    date.setHours(0, 0, 0, 0);
    return date.toISOString().slice(0, 10);
  });
  const [reviewsEndDate, setReviewsEndDate] = useState(() => {
    const date = new Date();
    date.setHours(23, 59, 59, 0);
    return date.toISOString().slice(0, 10);
  });
  const [reviewsRatingFilter, setReviewsRatingFilter] = useState<"all" | 1 | 2 | 3 | 4 | 5>("all");
  const [isReviewsFilterOpen, setIsReviewsFilterOpen] = useState(false);
  const [expensesStartDate, setExpensesStartDate] = useState(() => {
    const date = new Date();
    date.setHours(0, 0, 0, 0);
    return date.toISOString().slice(0, 10);
  });
  const [expensesEndDate, setExpensesEndDate] = useState(() => {
    const date = new Date();
    date.setHours(23, 59, 59, 0);
    return date.toISOString().slice(0, 10);
  });
  const [isExpensesFilterOpen, setIsExpensesFilterOpen] = useState(false);
  const [restaurantDebts, setRestaurantDebts] = useState<RestaurantDebt[]>([]);
  const [isDebtsLoading, setIsDebtsLoading] = useState(false);
  const [isSavingDebt, setIsSavingDebt] = useState(false);
  const [debtHistoryOpen, setDebtHistoryOpen] = useState(false);
  const [debtHistoryStartDate, setDebtHistoryStartDate] = useState(() => {
    const date = new Date();
    date.setHours(0, 0, 0, 0);
    return date.toISOString().slice(0, 10);
  });
  const [debtHistoryEndDate, setDebtHistoryEndDate] = useState(() => {
    const date = new Date();
    date.setHours(23, 59, 59, 0);
    return date.toISOString().slice(0, 10);
  });
  const [debtHistoryType, setDebtHistoryType] = useState<"all" | "Je dois" | "On me doit">("all");
  const [debtForm, setDebtForm] = useState({ creditor: "", amount: "", description: "", debt_type: "Je dois" as "Je dois" | "On me doit", debt_date: new Date().toISOString().slice(0, 10) });
  const [dishModal, setDishModal] = useState<"add" | "edit" | null>(null);
  const [selectedDish, setSelectedDish] = useState<Dish | null>(null);
  const [dishForm, setDishForm] = useState({
    name: "",
    description: "",
    price: "",
    photo_url: "",
  });
  const [isSavingDish, setIsSavingDish] = useState(false);
  const [menuId, setMenuId] = useState<number | null>(null);
  const [publicMenuDishes, setPublicMenuDishes] = useState<Dish[]>([]);
  const [isPublicMenuLoading, setIsPublicMenuLoading] = useState(false);
  const [cartItems, setCartItems] = useState<CartItem[]>([]);
  const orderPanelRef = useRef<HTMLFormElement | null>(null);
  const shouldScrollToOrderForm = useRef(false);
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [isDeliverySelected, setIsDeliverySelected] = useState(false);
  const [deliveryAddress, setDeliveryAddress] = useState("");
  const [orderNotes, setOrderNotes] = useState("");
  const [isOrderSubmitting, setIsOrderSubmitting] = useState(false);
  const [orderSuccess, setOrderSuccess] = useState("");
  const [orderError, setOrderError] = useState("");
  const [showOrders, setShowOrders] = useState(false);
  const [orderNumber, setOrderNumber] = useState(
    () => localStorage.getItem("menu-sokone-last-order-number") ?? "",
  );
  const [trackingNumber, setTrackingNumber] = useState(
    () => localStorage.getItem("menu-sokone-last-order-number") ?? "",
  );
  const [trackingPhone, setTrackingPhone] = useState("");
  const [numberCopied, setNumberCopied] = useState(false);
  const [ratingValue, setRatingValue] = useState(0);
  const [reviewText, setReviewText] = useState("");
  const [ratingSubmitted, setRatingSubmitted] = useState(false);
  const [trackedOrder, setTrackedOrder] = useState<{
    id: number;
    restaurantName: string;
    restaurantPhones: string[];
    status: string;
    total_amount: number;
    created_at: string;
    notes: string | null;
    rating: number | null;
    review: string | null;
    items: Array<{ name: string; quantity: number; unit_price: number }>;
  } | null>(null);
  const [trackingLoading, setTrackingLoading] = useState(false);
  const [trackingError, setTrackingError] = useState("");
  const [adminPanel, setAdminPanel] = useState<"settings" | "help" | null>(
    null,
  );
  const [adminPage, setAdminPage] = useState<
    "dashboard" | "restaurants" | "menus" | "orders" | "reviews" | "subscriptions" | "views" | "dish_stats" | "qrcode"
  >("dashboard");
  const [qrPageError, setQrPageError] = useState("");
  const [adminTopDishes, setAdminTopDishes] = useState<RestaurantTopDishStat[]>([]);
  const [isAdminTopDishesLoading, setIsAdminTopDishesLoading] = useState(false);
  const [adminTopDishesError, setAdminTopDishesError] = useState("");
  const [publicAnalyticsRows, setPublicAnalyticsRows] = useState<PublicPageAnalyticsRecord[]>([]);
  const [publicAnalyticsBuckets, setPublicAnalyticsBuckets] = useState<Date[]>([]);
  const [isPublicAnalyticsLoading, setIsPublicAnalyticsLoading] = useState(false);
  const [publicAnalyticsError, setPublicAnalyticsError] = useState("");
  const [reviewModalRestaurantId, setReviewModalRestaurantId] = useState<
    number | null
  >(null);
  const isPublicInitialLoading =
    (isLoading || isSiteSettingsLoading) &&
    !showLogin &&
    !showOrders &&
    !showRestaurateur &&
    (showHome || isAuthenticated);
  const {
    messageIndex: loadingMessageIndex,
    typedMessage: typedLoadingMessage,
  } = useAnimatedLoadingMessage(isPublicInitialLoading, restaurantLoadingMessages);
  const {
    messageIndex: menuLoadingMessageIndex,
    typedMessage: typedMenuLoadingMessage,
  } = useAnimatedLoadingMessage(
    isPublicMenuLoading && modal === "details" && !showRestaurateur,
    menuLoadingMessages,
  );
  useEffect(() => {
    if (!likeAnimation) return;
    const timeoutId = window.setTimeout(() => setLikeAnimation(null), 700);
    return () => window.clearTimeout(timeoutId);
  }, [likeAnimation]);
  const publicAnalyticsTarget = useMemo(() => {
    if (
      showRestaurateur ||
      showLogin ||
      isAuthenticated ||
      isLoading ||
      isSiteSettingsLoading
    ) {
      return null;
    }
    if (showOrders) {
      return { pageKey: "order_tracking" as const, restaurantId: null };
    }
    if (
      showHome &&
      modal === "details" &&
      selected &&
      selected.status === "open" &&
      !selected.is_suspended
    ) {
      return { pageKey: "restaurant_menu" as const, restaurantId: selected.id };
    }
    if (showHome) return { pageKey: "home" as const, restaurantId: null };
    return null;
  }, [
    isAuthenticated,
    isLoading,
    isSiteSettingsLoading,
    modal,
    selected?.id,
    selected?.is_suspended,
    selected?.status,
    showHome,
    showLogin,
    showOrders,
    showRestaurateur,
  ]);
  useEffect(() => {
    const client = supabase;
    if (!client || !publicAnalyticsTarget) return;

    let activeSince =
      document.visibilityState === "visible" ? Date.now() : null;
    let pendingSeconds = 0;
    let isSending = false;

    const flushActiveTime = async () => {
      if (activeSince !== null) {
        const elapsedSeconds = Math.floor((Date.now() - activeSince) / 1000);
        if (elapsedSeconds > 0) {
          pendingSeconds += elapsedSeconds;
          activeSince += elapsedSeconds * 1000;
        }
      }
      if (isSending || pendingSeconds < 1) return;

      const durationSeconds = Math.min(pendingSeconds, 60);
      pendingSeconds -= durationSeconds;
      isSending = true;
      const { error: analyticsError } = await client.rpc(
        "record_public_page_time",
        {
          p_page_key: publicAnalyticsTarget.pageKey,
          p_restaurant_id: publicAnalyticsTarget.restaurantId,
          p_duration_seconds: durationSeconds,
        },
      );
      isSending = false;

      if (analyticsError) {
        pendingSeconds += durationSeconds;
        console.error("Impossible d’enregistrer le temps de consultation.", analyticsError);
        return;
      }
      if (pendingSeconds >= 1) void flushActiveTime();
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        if (activeSince === null) activeSince = Date.now();
      } else {
        void flushActiveTime();
        activeSince = null;
      }
    };

    const intervalId = window.setInterval(() => {
      void flushActiveTime();
    }, 30_000);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("pagehide", flushActiveTime);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("pagehide", flushActiveTime);
      void flushActiveTime();
    };
  }, [publicAnalyticsTarget]);
  useEffect(() => {
    if (adminPage !== "views") return;

    const client = supabase;
    let cancelled = false;
    let requestInFlight = false;
    const loadPublicAnalytics = async (showLoading: boolean) => {
      if (requestInFlight) return;
      requestInFlight = true;
      if (showLoading) {
        setIsPublicAnalyticsLoading(true);
        setPublicAnalyticsError("");
      }

      try {
        if (!client) {
          throw new Error("La connexion à la base de données est indisponible.");
        }

        const latestBucket = new Date();
        latestBucket.setUTCMinutes(0, 0, 0);
        const buckets = Array.from({ length: 24 }, (_, index) =>
          new Date(latestBucket.getTime() - (23 - index) * 60 * 60 * 1000),
        );
        const { data, error: analyticsLoadError } = await client
          .from("public_page_analytics")
          .select("hour_start, page_key, restaurant_id, duration_seconds")
          .gte("hour_start", buckets[0].toISOString())
          .lte("hour_start", buckets[buckets.length - 1].toISOString());
        if (analyticsLoadError) throw analyticsLoadError;

        if (!cancelled) {
          setPublicAnalyticsBuckets(buckets);
          setPublicAnalyticsRows(
            (data ?? []).flatMap((record) =>
              isPublicAnalyticsPageKey(record.page_key)
                ? [{
                    hour_start: record.hour_start,
                    page_key: record.page_key,
                    restaurant_id: Number(record.restaurant_id),
                    duration_seconds: Number(record.duration_seconds),
                  }]
                : [],
            ),
          );
          setPublicAnalyticsError("");
        }
      } catch (loadError) {
        if (!cancelled) {
          setPublicAnalyticsError(
            `Impossible de charger les statistiques : ${
              loadError instanceof Error ? loadError.message : "erreur inconnue"
            }`,
          );
        }
      } finally {
        requestInFlight = false;
        if (!cancelled && showLoading) setIsPublicAnalyticsLoading(false);
      }
    };

    void loadPublicAnalytics(true);
    const intervalId = window.setInterval(() => {
      void loadPublicAnalytics(false);
    }, 60_000);
    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
    };
  }, [adminPage]);
  useEffect(() => {
    if (adminPage !== "dish_stats") return;

    const client = supabase;
    let cancelled = false;
    let requestInFlight = false;
    const loadTopDishes = async (showLoading: boolean) => {
      if (requestInFlight) return;
      requestInFlight = true;
      if (showLoading) {
        setIsAdminTopDishesLoading(true);
        setAdminTopDishesError("");
      }

      try {
        if (!client) {
          throw new Error("La connexion à la base de données est indisponible.");
        }

        const { data, error: statsError } = await client.rpc(
          "get_restaurant_top_dishes",
        );
        if (statsError) throw statsError;

        const records: unknown = data;
        if (!Array.isArray(records)) {
          throw new Error("Réponse de statistiques invalide.");
        }
        const parsedRecords = records.map((value: unknown) => {
          if (typeof value !== "object" || value === null) {
            throw new Error("Une ligne de statistiques est invalide.");
          }
          const record = value as Record<string, unknown>;
          const restaurantId = Number(record.restaurant_id);
          const dishId = Number(record.dish_id);
          const quantityOrdered = Number(record.quantity_ordered);
          if (
            typeof record.restaurant_name !== "string" ||
            typeof record.dish_name !== "string" ||
            !Number.isSafeInteger(restaurantId) ||
            !Number.isSafeInteger(dishId) ||
            !Number.isFinite(quantityOrdered) ||
            quantityOrdered < 0
          ) {
            throw new Error("Une ligne de statistiques contient des données invalides.");
          }
          return {
            restaurant_id: restaurantId,
            restaurant_name: record.restaurant_name,
            dish_id: dishId,
            dish_name: record.dish_name,
            quantity_ordered: quantityOrdered,
          };
        });

        if (!cancelled) {
          setAdminTopDishes(parsedRecords);
          setAdminTopDishesError("");
        }
      } catch (loadError) {
        if (!cancelled) {
          setAdminTopDishesError(
            `Impossible de charger les statistiques des plats : ${
              loadError instanceof Error ? loadError.message : "erreur inconnue"
            }`,
          );
        }
      } finally {
        requestInFlight = false;
        if (!cancelled && showLoading) setIsAdminTopDishesLoading(false);
      }
    };

    void loadTopDishes(true);
    const intervalId = window.setInterval(() => {
      void loadTopDishes(false);
    }, 60_000);
    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
    };
  }, [adminPage]);
  useEffect(() => {
    const client = supabase;
    if (!client) {
      setIsSiteSettingsLoading(false);
      return;
    }

    let cancelled = false;
    const loadSiteSettings = async () => {
      try {
        const { data, error: settingsLoadError } = await client
          .from("site_settings")
          .select("logo_data, home_title, home_subtitle, suspension_message, suspension_contact_numbers")
          .eq("id", 1)
          .maybeSingle();
        if (settingsLoadError?.code === "42703" || settingsLoadError?.code === "PGRST204") {
          const legacyResult = await client
            .from("site_settings")
            .select("logo_data, home_title, home_subtitle")
            .eq("id", 1)
            .maybeSingle();
          if (legacyResult.error) throw legacyResult.error;
          if (legacyResult.data) {
            const legacySettings: SiteSettings = {
              ...DEFAULT_SITE_SETTINGS,
              logo_data: typeof legacyResult.data.logo_data === "string" ? legacyResult.data.logo_data : null,
              home_title:
                typeof legacyResult.data.home_title === "string"
                  ? legacyResult.data.home_title
                  : DEFAULT_SITE_SETTINGS.home_title,
              home_subtitle:
                typeof legacyResult.data.home_subtitle === "string"
                  ? legacyResult.data.home_subtitle
                  : DEFAULT_SITE_SETTINGS.home_subtitle,
            };
            if (!cancelled) {
              setSiteSettings(legacySettings);
              setSiteSettingsDraft(legacySettings);
              setSiteSettingsError("Appliquez le schéma Supabase mis à jour pour configurer le message et les numéros de suspension.");
            }
          }
          return;
        }
        if (settingsLoadError) throw settingsLoadError;

        if (data) {
          const loadedSettings: SiteSettings = {
            logo_data: typeof data.logo_data === "string" ? data.logo_data : null,
            home_title:
              typeof data.home_title === "string"
                ? data.home_title
                : DEFAULT_SITE_SETTINGS.home_title,
            home_subtitle:
              typeof data.home_subtitle === "string"
                ? data.home_subtitle
                : DEFAULT_SITE_SETTINGS.home_subtitle,
            suspension_message:
              typeof data.suspension_message === "string"
                ? data.suspension_message
                : DEFAULT_SITE_SETTINGS.suspension_message,
            suspension_contact_numbers:
              typeof data.suspension_contact_numbers === "string"
                ? data.suspension_contact_numbers
                : DEFAULT_SITE_SETTINGS.suspension_contact_numbers,
          };
          if (!cancelled) {
            setSiteSettings(loadedSettings);
            setSiteSettingsDraft(loadedSettings);
          }
        }
      } catch (settingsLoadError) {
        if (!cancelled) {
          setSiteSettingsError(
            `Impossible de charger les paramètres du site : ${
              settingsLoadError instanceof Error
                ? settingsLoadError.message
                : "erreur inconnue"
            }`,
          );
        }
      } finally {
        if (!cancelled) setIsSiteSettingsLoading(false);
      }
    };

    void loadSiteSettings();
    return () => {
      cancelled = true;
    };
  }, []);
  useEffect(() => {
    const isPublicPage = showHome || showOrders || showLogin;
    if (!isPublicPage) {
      setIsHomeHeaderCompact(false);
      return;
    }

    const updateHeaderOnScroll = () => {
      setIsHomeHeaderCompact(showLogin || showOrders || window.scrollY > 24);
    };

    updateHeaderOnScroll();
    window.addEventListener("scroll", updateHeaderOnScroll, { passive: true });
    return () => window.removeEventListener("scroll", updateHeaderOnScroll);
  }, [showHome, showOrders, showLogin]);
  useEffect(() => {
    if (!showHome) {
      setIsHomeBottomNavHidden(false);
      return;
    }

    let previousScrollY = window.scrollY;
    let accumulatedScroll = 0;
    const updateBottomNavOnScroll = () => {
      const currentScrollY = window.scrollY;
      const scrollDelta = currentScrollY - previousScrollY;

      if (currentScrollY <= 24) {
        accumulatedScroll = 0;
        setIsHomeBottomNavHidden(false);
      } else if (scrollDelta > 0) {
        accumulatedScroll += scrollDelta;
        if (accumulatedScroll > 6) {
          accumulatedScroll = 0;
          setIsHomeBottomNavHidden(true);
        }
      } else {
        accumulatedScroll = 0;
      }

      previousScrollY = currentScrollY;
    };

    window.addEventListener("scroll", updateBottomNavOnScroll, { passive: true });
    return () => window.removeEventListener("scroll", updateBottomNavOnScroll);
  }, [showHome]);
  const notificationAudio = useRef<HTMLAudioElement | null>(null);
  const playOrderNotification = () => {
    const audio = notificationAudio.current ?? new Audio("/sounds/new-order.mp3");
    notificationAudio.current = audio;
    audio.volume = 1;
    audio.currentTime = 0;
    void audio.play().catch(() => undefined);
  };
  const ensureRestaurantMenu = async (restaurantId: number) => {
    if (!supabase) return null;
    const cachedMenuId = menuIdCache.get(restaurantId);
    if (cachedMenuId) return { id: cachedMenuId };

    const { data: existingMenu, error: menuQueryError } = await supabase
      .from("menus")
      .select("id")
      .eq("restaurant_id", restaurantId)
      .eq("is_active", true)
      .order("id", { ascending: true })
      .limit(1)
      .maybeSingle();
    if (menuQueryError) throw menuQueryError;
    if (existingMenu) {
      menuIdCache.set(restaurantId, existingMenu.id);
      return existingMenu;
    }

    const { data: createdMenu, error: menuInsertError } = await supabase
      .from("menus")
      .insert({
        restaurant_id: restaurantId,
        name: "Menu principal",
        description: "Catalogue du restaurant",
        is_active: true,
      })
      .select("id")
      .single();
    if (menuInsertError || !createdMenu) {
      const { data: concurrentMenu } = await supabase
        .from("menus")
        .select("id")
        .eq("restaurant_id", restaurantId)
        .eq("is_active", true)
        .order("id", { ascending: true })
        .limit(1)
        .maybeSingle();
      if (concurrentMenu) {
        menuIdCache.set(restaurantId, concurrentMenu.id);
        return concurrentMenu;
      }
      throw menuInsertError ?? new Error("création du menu impossible");
    }
    menuIdCache.set(restaurantId, createdMenu.id);
    return createdMenu;
  };
  useEffect(() => {
    localStorage.setItem(
      RESTAURANT_CREDENTIALS_KEY,
      JSON.stringify(restaurantCredentials),
    );
  }, [restaurantCredentials]);

  const handleSiteLogoChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setSiteSettingsError("Choisissez un fichier image valide.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setSiteSettingsError("Le logo ne doit pas dépasser 5 Mo.");
      return;
    }

    try {
      const logoData = await readOptimizedImage(file, 512);
      setSiteSettingsDraft((current) => ({ ...current, logo_data: logoData }));
      setSiteSettingsError("");
      setSiteSettingsMessage("");
    } catch (imageError) {
      setSiteSettingsError(
        `Impossible de lire ce logo : ${
          imageError instanceof Error ? imageError.message : "fichier invalide"
        }`,
      );
    }
  };

  const saveSiteSettings = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!supabase) {
      setSiteSettingsError("La connexion à la base de données est indisponible.");
      return;
    }

    const nextSettings = {
      ...siteSettingsDraft,
      home_title: siteSettingsDraft.home_title.trim(),
      home_subtitle: siteSettingsDraft.home_subtitle.trim(),
      suspension_message: siteSettingsDraft.suspension_message.trim(),
      suspension_contact_numbers: siteSettingsDraft.suspension_contact_numbers.trim(),
    };
    if (!nextSettings.home_title || !nextSettings.home_subtitle || !nextSettings.suspension_message) {
      setSiteSettingsError("Le titre, le texte d’accueil et le message de suspension sont obligatoires.");
      return;
    }

    setIsSavingSiteSettings(true);
    setSiteSettingsError("");
    setSiteSettingsMessage("");
    try {
      const { error: saveError } = await supabase
        .from("site_settings")
        .upsert(
          { id: 1, ...nextSettings, updated_at: new Date().toISOString() },
          { onConflict: "id" },
        );
      if (saveError) {
        setSiteSettingsError(
          `Impossible d’enregistrer les paramètres : ${saveError.message}`,
        );
        return;
      }

      setSiteSettings(nextSettings);
      setSiteSettingsDraft(nextSettings);
      setSiteSettingsMessage("Les paramètres du site ont été enregistrés.");
    } catch (saveError) {
      setSiteSettingsError(
        `Impossible d’enregistrer les paramètres : ${
          saveError instanceof Error ? saveError.message : "erreur inconnue"
        }`,
      );
    } finally {
      setIsSavingSiteSettings(false);
    }
  };

  const moveRestaurantInOrder = (restaurantId: number, direction: -1 | 1) => {
    const currentIndex = restaurantOrderDraft.indexOf(restaurantId);
    const targetIndex = currentIndex + direction;
    if (currentIndex < 0 || targetIndex < 0 || targetIndex >= restaurantOrderDraft.length) {
      return;
    }

    const next = [...restaurantOrderDraft];
    [next[currentIndex], next[targetIndex]] = [next[targetIndex], next[currentIndex]];
    setRestaurantOrderDraft(next);
    setRestaurantOrderAnimation({
      restaurantId,
      direction,
    });
    setRestaurantOrderError("");
    setRestaurantOrderMessage(
      `${restaurants.find((restaurant) => restaurant.id === restaurantId)?.name ?? "Le restaurant"} a été ${
        direction === -1 ? "monté" : "descendu"
      } à la position ${targetIndex + 1}. Enregistrez l’ordre pour l’appliquer sur l’accueil.`,
    );
  };

  const saveRestaurantOrder = async () => {
    if (!supabase) {
      setRestaurantOrderError("La connexion à la base de données est indisponible.");
      return;
    }

    const availableIds = new Set(restaurants.map((restaurant) => restaurant.id));
    const uniqueDraftIds = restaurantOrderDraft.filter(
      (id, index) => availableIds.has(id) && restaurantOrderDraft.indexOf(id) === index,
    );
    const draftIds = new Set(uniqueDraftIds);
    const orderedIds = [
      ...uniqueDraftIds,
      ...restaurants
        .map((restaurant) => restaurant.id)
        .filter((id) => !draftIds.has(id)),
    ];

    setIsSavingRestaurantOrder(true);
    setRestaurantOrderError("");
    setRestaurantOrderMessage("");
    try {
      const { error: saveError } = await supabase.rpc(
        "set_restaurant_display_order",
        { p_restaurant_ids: orderedIds },
      );
      if (saveError) {
        throw saveError;
      }

      const restaurantsById = new Map(
        restaurants.map((restaurant) => [restaurant.id, restaurant]),
      );
      setRestaurants(
        orderedIds.flatMap((id) => {
          const restaurant = restaurantsById.get(id);
          return restaurant ? [restaurant] : [];
        }),
      );
      setRestaurantOrderDraft(orderedIds);
      setRestaurantOrderMessage("L’ordre des restaurants a été enregistré.");
    } catch (saveError) {
      setRestaurantOrderError(
        `Impossible d’enregistrer l’ordre : ${
          saveError instanceof Error ? saveError.message : "erreur inconnue"
        }. Vérifiez que la migration du schéma Supabase a été appliquée.`,
      );
    } finally {
      setIsSavingRestaurantOrder(false);
    }
  };

  const persistRestaurantCredentials = async (
    email: string,
    password: string,
    restaurantId: number,
  ) => {
    const normalizedEmail = normalizeRestaurantEmail(email);
    const nextCredentials = {
      ...restaurantCredentials,
      [normalizedEmail]: { password, restaurantId },
    };
    setRestaurantCredentials(nextCredentials);
    localStorage.setItem(RESTAURANT_CREDENTIALS_KEY, JSON.stringify(nextCredentials));

    if (!supabase) return;

    const { error } = await supabase
      .from("restaurant_credentials")
      .upsert(
        {
          email: normalizedEmail,
          password,
          restaurant_id: restaurantId,
        },
        { onConflict: "email" },
      );

    if (error) {
      console.warn("Impossible de synchroniser les identifiants restaurateur côté Supabase", error);
    }
  };

  useEffect(() => {
    try {
      const cacheSafeRestaurants = restaurants.map((restaurant) => ({
        ...restaurant,
        photo_url: restaurant.photo_url.startsWith("data:")
          ? ""
          : restaurant.photo_url,
      }));
      localStorage.setItem(
        RESTAURANTS_CACHE_KEY,
        JSON.stringify(cacheSafeRestaurants),
      );
    } catch (cacheError) {
      console.warn("Impossible de mettre à jour le cache des restaurants.", cacheError);
    }
  }, [restaurants]);

  useEffect(() => {
    try {
      const savedVisitorId = localStorage.getItem(PUBLIC_LIKE_VISITOR_ID_KEY);
      if (savedVisitorId && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(savedVisitorId)) {
        setPublicLikeVisitorId(savedVisitorId);
        return;
      }

      const visitorId = createPublicLikeVisitorId();
      localStorage.setItem(PUBLIC_LIKE_VISITOR_ID_KEY, visitorId);
      setPublicLikeVisitorId(visitorId);
    } catch (visitorError) {
      console.warn("Impossible de préparer l’identifiant anonyme des mentions J’aime.", visitorError);
      setRestaurantLikeError(
        "Impossible d’activer les mentions J’aime : le stockage du navigateur est indisponible.",
      );
      setIsRestaurantLikesLoading(false);
    }
  }, []);

  useEffect(() => {
    const loadRestaurants = async () => {
      if (supabase === null) {
        setIsLoading(false);
        return;
      }

      const { data, error: queryError } = await supabase
        .from("restaurants")
        .select(
          "id, name, status, is_suspended, phone, address, position, owner_email, photo_url, subscription_plan, display_order, created_at",
        )
        .order("display_order", { ascending: true })
        .order("created_at", { ascending: true });

      if (queryError) {
        const columnMissing = queryError.message.includes("subscription_plan");
        const displayOrderMissing = queryError.message.includes("display_order");
        setSubscriptionPlanSupported(!columnMissing);
        if (!columnMissing && !displayOrderMissing) {
          setError(
            "Les données Supabase sont indisponibles pour le moment. Vérifiez les politiques de lecture de la table restaurants.",
          );
          setIsLoading(false);
          return;
        }

        const legacyResult = await supabase
          .from("restaurants")
          .select("id, name, status, is_suspended, created_at")
          .order("created_at", { ascending: true });

        if (legacyResult.error) {
          setError(
            "Les données Supabase sont indisponibles pour le moment. Vérifiez les politiques de lecture de la table restaurants.",
          );
        } else if (legacyResult.data) {
          setRestaurants(
            legacyResult.data.map((restaurant) => ({
              id: restaurant.id,
              name: restaurant.name,
              phone: "+221 77 000 00 00",
              address: "Sokone, Sénégal",
              position: "14.0800, -16.3700",
              email: "contact@menu-sokone.sn",
              photo_url: "",
              status: restaurant.status === "Ouvert" ? "open" : "closed",
              is_suspended: restaurant.is_suspended,
              joined: new Date(restaurant.created_at).toLocaleDateString(
                "fr-FR",
                { day: "2-digit", month: "long", year: "numeric" },
              ),
            })),
          );
          setError(
            columnMissing
              ? "La colonne subscription_plan n’existe pas encore dans votre base Supabase. Appliquez la migration SQL pour activer les abonnements."
              : displayOrderMissing
                ? "La colonne display_order n’existe pas encore dans votre base Supabase. Appliquez la migration SQL du schéma pour activer le classement des restaurants."
                : null,
          );
        }
      } else if (data) {
        setSubscriptionPlanSupported(true);
        const loadedRestaurants: Restaurant[] = data.map((restaurant): Restaurant => ({
          id: restaurant.id,
          name: restaurant.name,
          phone: restaurant.phone ?? "+221 77 000 00 00",
          address: restaurant.address ?? "Sokone, Sénégal",
          position: restaurant.position ?? "14.0800, -16.3700",
          email: restaurant.owner_email ?? "contact@menu-sokone.sn",
          photo_url: restaurant.photo_url ?? "",
          subscription_plan: restaurant.subscription_plan === "success" || restaurant.subscription_plan === "leader" ? restaurant.subscription_plan : "visibility",
          status: restaurant.status === "Ouvert" ? "open" : "closed",
          is_suspended: restaurant.is_suspended,
          joined: new Date(restaurant.created_at).toLocaleDateString(
            "fr-FR",
            { day: "2-digit", month: "long", year: "numeric" },
          ),
        }));
        setRestaurants(loadedRestaurants);
        setRestaurantOrderDraft(loadedRestaurants.map((restaurant) => restaurant.id));
      }

      setIsLoading(false);
    };

    void loadRestaurants().catch((loadError: unknown) => {
      setError(
        `Impossible de charger les restaurants : ${
          loadError instanceof Error ? loadError.message : "erreur inconnue"
        }`,
      );
      setIsLoading(false);
    });
  }, []);

  useEffect(() => {
    const availableIds = new Set(restaurants.map((restaurant) => restaurant.id));
    setRestaurantOrderDraft((current) => {
      const retainedIds = current.filter((id) => availableIds.has(id));
      const retainedSet = new Set(retainedIds);
      return [
        ...retainedIds,
        ...restaurants
          .map((restaurant) => restaurant.id)
          .filter((id) => !retainedSet.has(id)),
      ];
    });
  }, [restaurants]);

  useEffect(() => {
    if (!restaurantOrderAnimation || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      return;
    }

    const element = restaurantOrderItemRefs.current.get(restaurantOrderAnimation.restaurantId);
    if (!element || typeof element.animate !== "function") return;

    element.getAnimations().forEach((animation) => animation.cancel());
    const animation = element.animate(
      [
        {
          transform: `translateY(${restaurantOrderAnimation.direction === -1 ? "12px" : "-12px"})`,
          backgroundColor: "#fff0e8",
          boxShadow: "0 0 0 2px rgba(236, 137, 94, 0.22)",
        },
        {
          transform: "translateY(0)",
          backgroundColor: "#fafbfd",
          boxShadow: "0 0 0 0 rgba(236, 137, 94, 0)",
        },
      ],
      { duration: 900, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)" },
    );

    return () => animation.cancel();
  }, [restaurantOrderAnimation]);

  useEffect(() => {
    const client = supabase;
    if (!client || !publicLikeVisitorId) {
      setIsRestaurantLikesLoading(false);
      return;
    }

    const restaurantIds = restaurants.map((restaurant) => restaurant.id);
    if (!restaurantIds.length) {
      setRestaurantLikeStats({});
      setIsRestaurantLikesLoading(false);
      return;
    }

    let cancelled = false;
    const loadRestaurantLikes = async () => {
      setIsRestaurantLikesLoading(true);
      setRestaurantLikeError("");
      try {
        const { data, error: likesError } = await client.rpc(
          "get_restaurant_like_stats",
          {
            p_restaurant_ids: restaurantIds,
            p_visitor_id: publicLikeVisitorId,
          },
        );
        if (likesError) throw likesError;
        if (!Array.isArray(data)) {
          throw new Error("La réponse des mentions J’aime est invalide.");
        }

        const nextStats: Record<number, { count: number; liked: boolean }> = {};
        for (const value of data as unknown[]) {
          if (typeof value !== "object" || value === null) {
            throw new Error("Une statistique de mentions J’aime est invalide.");
          }
          const record = value as Record<string, unknown>;
          const restaurantId = Number(record.restaurant_id);
          const count = Number(record.like_count);
          if (
            !Number.isSafeInteger(restaurantId) ||
            !Number.isSafeInteger(count) ||
            count < 0 ||
            typeof record.liked !== "boolean"
          ) {
            throw new Error("Une statistique de mentions J’aime contient des données invalides.");
          }
          nextStats[restaurantId] = { count, liked: record.liked };
        }

        if (!cancelled) setRestaurantLikeStats(nextStats);
      } catch (loadError) {
        if (!cancelled) {
          setRestaurantLikeError(
            `Impossible de charger les mentions J’aime : ${
              loadError instanceof Error ? loadError.message : "erreur inconnue"
            }`,
          );
        }
      } finally {
        if (!cancelled) setIsRestaurantLikesLoading(false);
      }
    };

    void loadRestaurantLikes();
    return () => {
      cancelled = true;
    };
  }, [publicLikeVisitorId, restaurants]);

  useEffect(() => {
    const client = supabase;
    if (
      !showRestaurateur ||
      !currentRestaurant ||
      restaurantPage !== "dashboard"
    ) {
      setRestaurantLikeGrowth([]);
      setIsRestaurantLikeGrowthLoading(false);
      setRestaurantLikeGrowthError("");
      return;
    }
    if (!client) {
      setRestaurantLikeGrowthError(
        "La connexion à la base de données est indisponible.",
      );
      setIsRestaurantLikeGrowthLoading(false);
      return;
    }

    let cancelled = false;
    let requestInFlight = false;
    const loadRestaurantLikeGrowth = async () => {
      if (requestInFlight) return;
      requestInFlight = true;
      setIsRestaurantLikeGrowthLoading(true);
      setRestaurantLikeGrowthError("");

      try {
        const { data, error: growthError } = await client.rpc(
          "get_restaurant_like_growth",
          {
            p_restaurant_id: currentRestaurant.id,
            p_start_date: dashboardStartDate,
            p_end_date: dashboardEndDate,
          },
        );
        if (growthError) throw growthError;
        if (!Array.isArray(data)) {
          throw new Error("La réponse de l’évolution des J’aime est invalide.");
        }

        const growth = (data as unknown[]).map((value) => {
          if (typeof value !== "object" || value === null) {
            throw new Error("Une ligne d’évolution des J’aime est invalide.");
          }
          const record = value as Record<string, unknown>;
          const count = Number(record.like_count);
          if (
            typeof record.like_date !== "string" ||
            !/^\d{4}-\d{2}-\d{2}$/.test(record.like_date) ||
            !Number.isSafeInteger(count) ||
            count < 0
          ) {
            throw new Error("Une ligne d’évolution des J’aime contient des données invalides.");
          }
          return { date: record.like_date, count };
        });

        if (!cancelled) setRestaurantLikeGrowth(growth);
      } catch (loadError) {
        if (!cancelled) {
          setRestaurantLikeGrowth([]);
          setRestaurantLikeGrowthError(
            `Impossible de charger l’évolution des J’aime : ${
              loadError instanceof Error ? loadError.message : "erreur inconnue"
            }`,
          );
        }
      } finally {
        requestInFlight = false;
        if (!cancelled) setIsRestaurantLikeGrowthLoading(false);
      }
    };

    void loadRestaurantLikeGrowth();
    const intervalId = window.setInterval(() => {
      void loadRestaurantLikeGrowth();
    }, 60_000);
    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
    };
  }, [
    currentRestaurant?.id,
    dashboardEndDate,
    dashboardStartDate,
    restaurantPage,
    showRestaurateur,
  ]);

  useEffect(() => {
    if (!supabase) return;
    const supabaseClient = supabase;

    const restaurantChannel = supabaseClient
      .channel("restaurants-live-sync")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "restaurants" },
        (payload) => {
          const record = (payload.new ?? payload.old) as {
            id?: number;
            name?: string;
            status?: string;
            is_suspended?: boolean;
            phone?: string;
            address?: string;
            position?: string;
            owner_email?: string;
            photo_url?: string;
            subscription_plan?: string;
            created_at?: string;
          };
          if (!record.id) return;
          if (payload.eventType === "DELETE") {
            setRestaurants((current) => current.filter((item) => item.id !== record.id));
            return;
          }
          const restaurant: Restaurant = {
            id: record.id,
            name: record.name ?? "Restaurant",
            phone: record.phone ?? "+221 77 000 00 00",
            address: record.address ?? "Sokone, Sénégal",
            position: record.position ?? "14.0800, -16.3700",
            email: record.owner_email ?? "contact@menu-sokone.sn",
            photo_url: record.photo_url ?? "",
            subscription_plan: record.subscription_plan === "success" || record.subscription_plan === "leader" ? record.subscription_plan : "visibility",
            status: record.status === "Ouvert" ? "open" : "closed",
            is_suspended: record.is_suspended ?? false,
            joined: record.created_at
              ? new Date(record.created_at).toLocaleDateString("fr-FR", {
                  day: "2-digit",
                  month: "long",
                  year: "numeric",
                })
              : "Aujourd'hui",
          };
          setRestaurants((current) => {
            const existing = current.find((item) => item.id === restaurant.id);
            const nextRestaurant = {
              ...restaurant,
              photo_url: restaurant.photo_url || existing?.photo_url || "",
              phone: restaurant.phone || existing?.phone || "+221 77 000 00 00",
              address: restaurant.address || existing?.address || "Sokone, Sénégal",
              position: restaurant.position || existing?.position || "14.0800, -16.3700",
              email: restaurant.email || existing?.email || "contact@menu-sokone.sn",
              is_suspended: record.is_suspended ?? existing?.is_suspended ?? false,
            };
            const exists = Boolean(existing);
            return exists
              ? current.map((item) => (item.id === restaurant.id ? nextRestaurant : item))
              : [...current, nextRestaurant];
          });
          setCurrentRestaurant((current) =>
            current?.id === restaurant.id
              ? {
                  ...current,
                  ...restaurant,
                  photo_url: current.photo_url || restaurant.photo_url || "",
                  phone: current.phone || restaurant.phone || "+221 77 000 00 00",
                  address: current.address || restaurant.address || "Sokone, Sénégal",
                  position: current.position || restaurant.position || "14.0800, -16.3700",
                  email: current.email || restaurant.email || "contact@menu-sokone.sn",
                }
              : current,
          );
        },
      )
      .subscribe();

    return () => {
      void supabaseClient.removeChannel(restaurantChannel);
    };
  }, []);

  useEffect(() => {
    const loadAdminOrders = async () => {
      if (!supabase) return;

      const { data, error: ordersError } = await supabase
        .from("orders")
        .select("id, restaurant_id, customer_name, status, rating, review, total_amount, created_at")
        .order("created_at", { ascending: false });

      if (ordersError) {
        setError(`Impossible de charger les données admin : ${ordersError.message}`);
        return;
      }

      setAdminOrders(
        (data ?? []).map((order) => ({
          id: order.id,
          restaurant_id: order.restaurant_id,
          customer_name: order.customer_name,
          status: order.status,
          rating: order.rating === null ? null : Number(order.rating),
          review: order.review ?? null,
          total_amount: Number(order.total_amount ?? 0),
          created_at: order.created_at,
        })),
      );
    };

    void loadAdminOrders();
  }, []);

  useEffect(() => {
    const loadAdminMenuAvailability = async () => {
      if (!supabase) return;

      const { data: menus, error: menusError } = await supabase
        .from("menus")
        .select("id, restaurant_id, is_active");

      if (menusError) {
        setError(`Impossible de charger l’état des menus : ${menusError.message}`);
        return;
      }

      const allMenus = menus ?? [];
      const activeMenus = allMenus.filter((menu) => menu.is_active);
      const menuIds = allMenus.map((menu) => menu.id);
      if (!menuIds.length) {
        setMenuAvailabilityByRestaurant({});
        setAdminMenuStats({ available: 0, suspended: 0, total: 0, today: 0 });
        return;
      }

      const { data: menuItems, error: itemsError } = await supabase
        .from("menu_items")
        .select("id, menu_id, is_available")
        .in("menu_id", menuIds);

      if (itemsError) {
        setError(`Impossible de charger les plats des menus : ${itemsError.message}`);
        return;
      }

      const { data: todayMenuItems, error: todayItemsError } = await supabase
        .from("restaurant_menu_days")
        .select("menu_item_id")
        .eq("menu_date", new Date().toISOString().slice(0, 10));

      if (todayItemsError) {
        setError(`Impossible de charger les plats du jour : ${todayItemsError.message}`);
        return;
      }

      const activeMenuIds = new Set(activeMenus.map((menu) => menu.id));
      const activeMenuItems = (menuItems ?? []).filter((item) => activeMenuIds.has(item.menu_id));
      setAdminMenuStats({
        available: activeMenuItems.filter((item) => item.is_available).length,
        suspended: activeMenuItems.filter((item) => !item.is_available).length,
        total: (menuItems ?? []).length,
        today: new Set((todayMenuItems ?? []).map((item) => item.menu_item_id)).size,
      });

      const availability: Record<number, boolean> = {};
      for (const menu of activeMenus) {
        availability[menu.restaurant_id] = (menuItems ?? []).some(
          (item) => item.menu_id === menu.id && item.is_available,
        );
      }
      setMenuAvailabilityByRestaurant(availability);
    };

    void loadAdminMenuAvailability();
  }, []);

  useEffect(() => {
    if (adminPage !== "menus") return;

    let cancelled = false;
    const loadAdminMenuDishes = async () => {
      setIsAdminMenuLoading(true);
      setAdminMenuError("");
      const activeRestaurants = restaurants.filter(
        (restaurant) => !restaurant.is_suspended,
      );
      const restaurantIds = activeRestaurants.map((restaurant) => restaurant.id);

      try {
        if (!supabase) {
          throw new Error("La connexion à la base de données est indisponible.");
        }
        if (!restaurantIds.length) {
          setAdminMenuDishes([]);
          return;
        }

        const { data: menus, error: menusError } = await supabase
          .from("menus")
          .select("id, restaurant_id")
          .in("restaurant_id", restaurantIds);
        if (menusError) throw menusError;

        const menuRecords = menus ?? [];
        const menuIds = menuRecords.map((menu) => menu.id);
        if (!menuIds.length) {
          if (!cancelled) setAdminMenuDishes([]);
          return;
        }

        const today = new Date().toISOString().slice(0, 10);
        const [
          { data: items, error: itemsError },
          { data: todayItems, error: todayItemsError },
        ] = await Promise.all([
          supabase
            .from("menu_items")
            .select("id, menu_id, name, description, price, image_url, is_available")
            .in("menu_id", menuIds)
            .order("created_at", { ascending: true }),
          supabase
            .from("restaurant_menu_days")
            .select("restaurant_id, menu_item_id")
            .in("restaurant_id", restaurantIds)
            .eq("menu_date", today),
        ]);
        if (itemsError) throw itemsError;
        if (todayItemsError) throw todayItemsError;

        const restaurantsById = new Map(
          activeRestaurants.map((restaurant) => [restaurant.id, restaurant]),
        );
        const restaurantIdByMenuId = new Map(
          menuRecords.map((menu) => [menu.id, menu.restaurant_id]),
        );
        const todayDishKeys = new Set(
          (todayItems ?? []).map(
            (item) => `${item.restaurant_id}:${item.menu_item_id}`,
          ),
        );

        if (!cancelled) {
          setAdminMenuDishes(
            (items ?? []).flatMap((item) => {
              const restaurantId = restaurantIdByMenuId.get(item.menu_id);
              const restaurant = restaurantId
                ? restaurantsById.get(restaurantId)
                : undefined;
              if (!restaurant || restaurant.is_suspended) return [];

              return [{
                id: item.id,
                menuId: item.menu_id,
                restaurantId,
                restaurantName: restaurant.name,
                name: item.name,
                description: item.description ?? "",
                price: Number(item.price),
                photo_url: item.image_url ?? "",
                available: item.is_available,
                today: todayDishKeys.has(`${restaurantId}:${item.id}`),
              }];
            }),
          );
        }
      } catch (loadError) {
        if (!cancelled) {
          setAdminMenuError(
            `Impossible de charger les menus : ${
              loadError instanceof Error ? loadError.message : "erreur inconnue"
            }`,
          );
        }
      } finally {
        if (!cancelled) setIsAdminMenuLoading(false);
      }
    };

    void loadAdminMenuDishes();
    return () => {
      cancelled = true;
    };
  }, [adminPage, restaurants]);

  useEffect(() => {
    if (!supabase) return;
    const supabaseClient = supabase;
    const adminOrdersChannel = supabaseClient
      .channel("admin-orders-live-sync")
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "orders" },
        (payload) => {
          const record = payload.new as AdminOrder;
          setAdminOrders((current) =>
            current.some((order) => order.id === record.id)
              ? current
              : [
                  {
                    ...record,
                    rating: record.rating === null ? null : Number(record.rating),
                    total_amount: Number(record.total_amount ?? 0),
                  },
                  ...current,
                ],
          );
        },
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "orders" },
        (payload) => {
          const record = payload.new as Partial<AdminOrder> & { id: number };
          setAdminOrders((current) =>
            current.map((order) =>
              order.id === record.id
                ? {
                    ...order,
                    ...record,
                    rating: record.rating === null ? null : Number(record.rating ?? order.rating ?? 0),
                    total_amount: Number(record.total_amount ?? order.total_amount),
                  }
                : order,
            ),
          );
        },
      )
      .on(
        "postgres_changes",
        { event: "DELETE", schema: "public", table: "orders" },
        (payload) => {
          const record = payload.old as { id: number };
          setAdminOrders((current) => current.filter((order) => order.id !== record.id));
        },
      )
      .subscribe();

    return () => {
      void supabaseClient.removeChannel(adminOrdersChannel);
    };
  }, []);

  useEffect(() => {
    const loadDishes = async () => {
      if (!showRestaurateur || !currentRestaurant || currentRestaurant.is_suspended || !supabase) return;

      setIsDishesLoading(true);
      setDishes([]);
      setMenuId(null);

      let menu;
      try {
        menu = await ensureRestaurantMenu(currentRestaurant.id);
      } catch (menuError) {
        setError(
          `Menu introuvable : ${menuError instanceof Error ? menuError.message : "création impossible"}`,
        );
        setIsDishesLoading(false);
        return;
      }
      if (!menu) {
        setIsDishesLoading(false);
        return;
      }

      setMenuId(menu.id);
      const [
        { data: items, error: itemsError },
        { data: todayItems, error: todayError },
      ] = await Promise.all([
        supabase
          .from("menu_items")
          .select("id, name, description, price, image_url, is_available")
          .eq("menu_id", menu.id)
          .order("created_at", { ascending: true }),
        supabase
          .from("restaurant_menu_days")
          .select("menu_item_id")
          .eq("restaurant_id", currentRestaurant.id)
          .eq("menu_date", new Date().toISOString().slice(0, 10)),
      ]);
      if (itemsError || todayError) {
        setError(
          `Impossible de charger le menu : ${(itemsError ?? todayError)?.message}`,
        );
        setIsDishesLoading(false);
        return;
      }
      const todayIds = new Set(
        (todayItems ?? []).map((item) => item.menu_item_id),
      );
      setDishes(
        (items ?? []).map((item) => ({
          id: item.id,
          menuId: menu.id,
          name: item.name,
          description: item.description ?? "",
          price: Number(item.price),
          photo_url: item.image_url ?? "",
          available: item.is_available,
          today: todayIds.has(item.id),
        })),
      );
      setError(null);
      setIsDishesLoading(false);
    };

    void loadDishes();
  }, [currentRestaurant?.id, currentRestaurant?.is_suspended, showRestaurateur]);

  useEffect(() => {
    const loadRestaurantOrders = async () => {
      if (!showRestaurateur || !currentRestaurant || currentRestaurant.is_suspended || !supabase) return;
      setIsOrdersLoading(true);
      const { data, error: ordersError } = await supabase
        .from("orders")
        .select("id, customer_name, customer_phone, delivery_address, notes, delivery_fee, payment_method, status, total_amount, rating, review, created_at")
        .eq("restaurant_id", currentRestaurant.id)
        .order("created_at", { ascending: false });
      if (ordersError) {
        setError(`Impossible de charger les commandes : ${ordersError.message}`);
      } else {
        setRestaurantOrders(
          (data ?? []).map((order) => ({
            ...order,
            delivery_fee: Number(order.delivery_fee ?? 0),
            total_amount: Number(order.total_amount ?? 0),
            payment_method: order.payment_method === "wave" ? "wave" : order.payment_method === "mobile" ? "mobile" : "sur_place",
            rating: order.rating ?? null,
            review: order.review ?? null,
          })),
        );
      }
      setIsOrdersLoading(false);
    };

    void loadRestaurantOrders();
  }, [currentRestaurant?.id, currentRestaurant?.is_suspended, showRestaurateur]);

  useEffect(() => {
    const loadRestaurantReviews = async () => {
      if (!showRestaurateur || !currentRestaurant || currentRestaurant.is_suspended || !supabase) return;
      setIsReviewsLoading(true);
      const { data, error: reviewsError } = await supabase
        .from("orders")
        .select("id, customer_name, rating, review, created_at")
        .eq("restaurant_id", currentRestaurant.id)
        .not("rating", "is", null)
        .order("created_at", { ascending: false });

      if (reviewsError) {
        setError(`Impossible de charger les avis : ${reviewsError.message}`);
        setIsReviewsLoading(false);
        return;
      }

      const reviewRows = data ?? [];
      const dishNameByOrderId = new Map<number, string>();
      const reviewIds = reviewRows.map((review) => review.id);

      if (reviewIds.length) {
        const { data: orderItems, error: itemsError } = await supabase
          .from("order_items")
          .select("order_id, menu_item_id")
          .in("order_id", reviewIds);

        if (!itemsError && orderItems?.length) {
          const menuItemIds = [...new Set(orderItems.map((item) => item.menu_item_id))];
          const { data: menuItems, error: menuItemsError } = menuItemIds.length
            ? await supabase.from("menu_items").select("id, name").in("id", menuItemIds)
            : { data: [], error: null };

          if (!menuItemsError) {
            const menuNameById = new Map((menuItems ?? []).map((item) => [item.id, item.name]));
            for (const item of orderItems) {
              const dishName = menuNameById.get(item.menu_item_id);
              if (dishName && !dishNameByOrderId.has(item.order_id)) {
                dishNameByOrderId.set(item.order_id, dishName);
              }
            }
          }
        }
      }

      setRestaurantReviews(
        reviewRows.map((review) => ({
          id: review.id,
          customer_name: review.customer_name,
          dish_name: dishNameByOrderId.get(review.id) ?? "Plat",
          rating: Number(review.rating),
          review: review.review ?? null,
          created_at: review.created_at,
        })),
      );
      setIsReviewsLoading(false);
    };

    void loadRestaurantReviews();
  }, [currentRestaurant?.id, currentRestaurant?.is_suspended, showRestaurateur]);

  useEffect(() => {
    if (!shouldScrollToOrderForm.current || !cartItems.length) return;

    shouldScrollToOrderForm.current = false;
    const frameId = window.requestAnimationFrame(() => {
      orderPanelRef.current?.scrollIntoView({
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "auto"
          : "smooth",
        block: "start",
      });
    });

    return () => window.cancelAnimationFrame(frameId);
  }, [cartItems]);

  useEffect(() => {
    if (!currentRestaurant) {
      setRestaurantPhoneNumbers([]);
      return;
    }

    const nextPhones = parsePhoneEntries(currentRestaurant.phone);
    setRestaurantPhoneNumbers(
      nextPhones.length ? nextPhones : [{ number: "", operator: "wave" }],
    );
  }, [currentRestaurant?.id]);

  useEffect(() => {
    if (!showRestaurateur || !currentRestaurant || currentRestaurant.is_suspended) return;
    const unlockAudio = () => {
      void notificationAudio.current?.load();
    };
    window.addEventListener("pointerdown", unlockAudio);
    window.addEventListener("keydown", unlockAudio);
    return () => {
      window.removeEventListener("pointerdown", unlockAudio);
      window.removeEventListener("keydown", unlockAudio);
    };
  }, [currentRestaurant?.id, currentRestaurant?.is_suspended, showRestaurateur]);

  const updateRestaurantPhones = async (nextPhones: RestaurantPhoneEntry[]) => {
    if (!currentRestaurant || !supabase) return;

    const normalizedPhones = nextPhones
      .map((entry) => ({
        number: entry.number.trim(),
        operator: entry.operator,
      }))
      .filter((entry) => entry.number);

    const phoneValue = normalizedPhones
      .map((entry) => formatPhoneEntry(entry))
      .join(" / ");

    const { error: phoneError } = await supabase
      .from("restaurants")
      .update({ phone: phoneValue })
      .eq("id", currentRestaurant.id);

    if (phoneError) {
      setError(`Le numéro de téléphone n’a pas pu être enregistré : ${phoneError.message}`);
      return;
    }

    const preservedPhoto = currentRestaurant.photo_url ?? "";
    setCurrentRestaurant((current) =>
      current
        ? { ...current, phone: phoneValue, photo_url: current.photo_url ?? preservedPhoto }
        : current,
    );
    setRestaurants((current) =>
      current.map((restaurant) =>
        restaurant.id === currentRestaurant.id
          ? { ...restaurant, phone: phoneValue, photo_url: restaurant.photo_url ?? preservedPhoto }
          : restaurant,
      ),
    );
    setRestaurantPhoneNumbers(
      normalizedPhones.length ? normalizedPhones : [{ number: "", operator: "wave" }],
    );
  };

  const addPhoneField = () => {
    setRestaurantPhoneNumbers((current) => {
      const lastValue = current[current.length - 1]?.number ?? "";
      if (lastValue === "") {
        return current.length > 0 ? current : [{ number: "", operator: "wave" }];
      }
      return [...current, { number: "", operator: "wave" }];
    });
  };

  const saveRestaurantPhoneNumbers = async () => {
    if (!currentRestaurant || !supabase) return;
    setError(null);

    const normalizedPhones = restaurantPhoneNumbers
      .map((entry) => ({
        number: entry.number.trim(),
        operator: entry.operator,
      }))
      .filter((entry) => entry.number);

    const seen = new Set<string>();
    const duplicatePhone = normalizedPhones.find(({ number }) => {
      const normalized = number.replace(/\D/g, "");
      if (seen.has(normalized)) return true;
      seen.add(normalized);
      return false;
    });

    if (duplicatePhone) {
      setError("Un numéro de téléphone ne peut pas être doublé dans la liste de ce restaurant.");
      return;
    }

    const { data: existingRestaurants, error: checkError } = await supabase
      .from("restaurants")
      .select("id, phone")
      .neq("id", currentRestaurant.id);

    if (checkError) {
      setError(`Vérification des numéros impossible : ${checkError.message}`);
      return;
    }

    const usedPhones = new Set<string>();
    for (const restaurant of existingRestaurants ?? []) {
      for (const phone of parsePhoneEntries(restaurant.phone ?? "")) {
        usedPhones.add(phone.number.replace(/\D/g, ""));
      }
    }

    const conflictPhone = normalizedPhones.find(({ number }) =>
      usedPhones.has(number.replace(/\D/g, "")),
    );
    if (conflictPhone) {
      setError(`Ce numéro est déjà utilisé par un autre restaurant : ${conflictPhone.number}`);
      return;
    }

    await updateRestaurantPhones(normalizedPhones.length ? normalizedPhones : [{ number: "", operator: "wave" }]);
  };

  useEffect(() => {
    if (!supabase || !showRestaurateur || !currentRestaurant || currentRestaurant.is_suspended) return;
    const supabaseClient = supabase;
    const orderChannel = supabaseClient
      .channel(`orders-live-${currentRestaurant.id}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "orders",
          filter: `restaurant_id=eq.${currentRestaurant.id}`,
        },
        (payload) => {
          const record = payload.new as RestaurantOrder;
          const nextOrder: RestaurantOrder = {
            ...record,
            delivery_fee: Number(record.delivery_fee ?? 0),
            total_amount: Number(record.total_amount ?? 0),
            payment_method: record.payment_method === "wave" ? "wave" : record.payment_method === "mobile" ? "mobile" : "sur_place",
          };
          setRestaurantOrders((current) => current.some((order) => order.id === nextOrder.id) ? current : [nextOrder, ...current]);
          playOrderNotification();
        },
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "orders",
          filter: `restaurant_id=eq.${currentRestaurant.id}`,
        },
        (payload) => {
          const record = payload.new as RestaurantOrder;
          setRestaurantOrders((current) => current.map((order) => order.id === record.id ? {
            ...order,
            ...record,
            delivery_fee: Number(record.delivery_fee ?? order.delivery_fee),
            total_amount: Number(record.total_amount ?? order.total_amount),
            payment_method: record.payment_method === "wave" ? "wave" : record.payment_method === "mobile" ? "mobile" : "sur_place",
          } : order));
          if (record.rating !== null && record.rating !== undefined) {
            setRestaurantReviews((current) => {
              const nextReview: RestaurantReview = {
                id: record.id,
                customer_name: record.customer_name,
                dish_name: "Plat",
                rating: Number(record.rating ?? 0),
                review: record.review ?? record.notes ?? null,
                created_at: record.created_at,
              };
              const exists = current.some((item) => item.id === record.id);
              return exists
                ? current.map((item) => (item.id === record.id ? nextReview : item))
                : [nextReview, ...current];
            });
          }
        },
      )
      .subscribe();

    return () => {
      void supabaseClient.removeChannel(orderChannel);
    };
  }, [currentRestaurant?.id, currentRestaurant?.is_suspended, showRestaurateur]);

  useEffect(() => {
    const loadRestaurantExpenses = async () => {
      if (!showRestaurateur || !currentRestaurant || currentRestaurant.is_suspended || !supabase) return;
      setIsExpensesLoading(true);
      const { data, error: expensesError } = await supabase
        .from("expenses")
        .select("id, category, amount, expense_date, description, created_at")
        .eq("restaurant_id", currentRestaurant.id)
        .order("expense_date", { ascending: false })
        .order("created_at", { ascending: false });
      if (expensesError) {
        setError(`Impossible de charger les dépenses : ${expensesError.message}`);
      } else {
        setRestaurantExpenses(
          (data ?? []).map((expense) => ({
            ...expense,
            amount: Number(expense.amount),
          })),
        );
      }
      setIsExpensesLoading(false);
    };

    void loadRestaurantExpenses();
  }, [currentRestaurant?.id, currentRestaurant?.is_suspended, showRestaurateur]);

  const saveExpense = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!supabase || !currentRestaurant) return;
    const amount = Number(expenseForm.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      setError("Indiquez un montant de dépense valide.");
      return;
    }
    setIsSavingExpense(true);
    setError(null);
    const { data, error: expenseError } = await supabase
      .from("expenses")
      .insert({
        restaurant_id: currentRestaurant.id,
        category: expenseForm.category,
        amount,
        description: expenseForm.description.trim() || null,
      })
      .select("id, category, amount, expense_date, description, created_at")
      .single();
    if (expenseError || !data) {
      setError(expenseError?.message ?? "La dépense n’a pas pu être enregistrée.");
    } else {
      setRestaurantExpenses((current) => [{ ...data, amount: Number(data.amount) }, ...current]);
      setExpenseForm({
        category: "Achats",
        amount: "",
        description: "",
      });
    }
    setIsSavingExpense(false);
  };

  useEffect(() => {
    const loadRestaurantDebts = async () => {
      if (!showRestaurateur || !currentRestaurant || currentRestaurant.is_suspended || !supabase) return;
      setIsDebtsLoading(true);
      const { data, error: debtsError } = await supabase
        .from("debts")
        .select("id, creditor, amount, description, debt_date, paid_at, debt_type, status, created_at")
        .eq("restaurant_id", currentRestaurant.id)
        .order("debt_date", { ascending: false })
        .order("created_at", { ascending: false });
      if (debtsError) {
        setError(`Impossible de charger les dettes : ${debtsError.message}`);
      } else {
        setRestaurantDebts(
          (data ?? []).map((debt) => ({
            ...debt,
            amount: Number(debt.amount),
            debt_type: debt.debt_type === "On me doit" ? "On me doit" : "Je dois",
            status: debt.status === "Payée" ? "Payée" : "À payer",
          })),
        );
      }
      setIsDebtsLoading(false);
    };

    void loadRestaurantDebts();
  }, [currentRestaurant?.id, currentRestaurant?.is_suspended, showRestaurateur]);

  const saveDebt = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!supabase || !currentRestaurant) return;
    const amount = Number(debtForm.amount);
    if (!debtForm.creditor.trim() || !Number.isFinite(amount) || amount <= 0) {
      setError("Indiquez un créancier et un montant de dette valide.");
      return;
    }
    setIsSavingDebt(true);
    setError(null);
    const { data, error: debtError } = await supabase
      .from("debts")
      .insert({
        restaurant_id: currentRestaurant.id,
        creditor: debtForm.creditor.trim(),
        amount,
        description: debtForm.description.trim() || null,
        debt_type: debtForm.debt_type,
        debt_date: debtForm.debt_date || new Date().toISOString().slice(0, 10),
      })
      .select("id, creditor, amount, description, debt_date, paid_at, debt_type, status, created_at")
      .single();
    if (debtError || !data) {
      setError(debtError?.message ?? "La dette n’a pas pu être enregistrée.");
    } else {
      setRestaurantDebts((current) => [{ ...data, amount: Number(data.amount), paid_at: data.paid_at ?? null, debt_type: data.debt_type === "On me doit" ? "On me doit" : "Je dois", status: data.status === "Payée" ? "Payée" : "À payer" }, ...current]);
      setDebtForm({ creditor: "", amount: "", description: "", debt_type: "Je dois", debt_date: new Date().toISOString().slice(0, 10) });
    }
    setIsSavingDebt(false);
  };

  const updateDebtStatus = async (debtId: number, status: "Payée") => {
    if (!supabase) return;
    const paidAt = status === "Payée" ? new Date().toISOString() : null;
    const { error: debtError } = await supabase.from("debts").update({ status, paid_at: paidAt }).eq("id", debtId);
    if (debtError) {
      setError(`Statut de dette impossible à modifier : ${debtError.message}`);
      return;
    }
    setRestaurantDebts((current) => current.map((debt) => debt.id === debtId ? { ...debt, status, paid_at: paidAt } : debt));
  };

  const updateOrderStatus = async (orderId: number, status: string) => {
    const order = restaurantOrders.find((current) => current.id === orderId);
    const currentStatusIndex = order
      ? orderProgressStatuses.findIndex((progressStatus) => progressStatus === order.status)
      : -1;
    const nextStatusIndex = orderProgressStatuses.findIndex(
      (progressStatus) => progressStatus === status,
    );
    const isCancellation = status === "Annulée";
    if (
      !supabase ||
      updatingOrderId !== null ||
      currentStatusIndex < 0 ||
      !order ||
      order.status === "Livrée" ||
      order.status === "Annulée" ||
      (!isCancellation && nextStatusIndex <= currentStatusIndex)
    ) {
      return;
    }

    const updatePayload =
      status === "Livrée"
        ? { status, payment_proof_url: null }
        : { status };
    setUpdatingOrderId(orderId);
    try {
      const { error: statusError } = await supabase
        .from("orders")
        .update(updatePayload)
        .eq("id", orderId);
      if (statusError) {
        setError(`Statut de commande impossible à modifier : ${statusError.message}`);
        return;
      }
      setRestaurantOrders((current) =>
        current.map((currentOrder) =>
          currentOrder.id === orderId
            ? { ...currentOrder, status }
            : currentOrder,
        ),
      );
    } finally {
      setUpdatingOrderId(null);
    }
  };

  useEffect(() => {
    if (!supabase || !showRestaurateur || !menuId || !currentRestaurant || currentRestaurant.is_suspended) return;
    const supabaseClient = supabase;
    const today = new Date().toISOString().slice(0, 10);
    const menuChannel = supabaseClient
      .channel(`menu-live-sync-${menuId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "menu_items",
          filter: `menu_id=eq.${menuId}`,
        },
        (payload) => {
          const record = (payload.new ?? payload.old) as {
            id?: number;
            menu_id?: number;
            name?: string;
            description?: string;
            price?: number;
            image_url?: string;
            is_available?: boolean;
          };
          if (!record.id) return;
          const recordId = record.id;
          if (payload.eventType === "DELETE") {
            setDishes((current) => current.filter((dish) => dish.id !== recordId));
            return;
          }
          setDishes((current) => {
            const existing = current.find((dish) => dish.id === recordId);
            const nextDish: Dish = {
              id: recordId,
              menuId,
              name: record.name ?? existing?.name ?? "Plat",
              description: record.description ?? existing?.description ?? "",
              price: Number(record.price ?? existing?.price ?? 0),
              photo_url: record.image_url ?? existing?.photo_url ?? "",
              available: record.is_available ?? existing?.available ?? true,
              today: existing?.today ?? false,
            };
            return existing
              ? current.map((dish) => (dish.id === nextDish.id ? nextDish : dish))
              : [...current, nextDish];
          });
        },
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "restaurant_menu_days",
          filter: `restaurant_id=eq.${currentRestaurant.id}`,
        },
        (payload) => {
          const record = (payload.new ?? payload.old) as {
            menu_item_id?: number;
            menu_date?: string;
          };
          if (!record.menu_item_id || record.menu_date !== today) return;
          const isToday = payload.eventType !== "DELETE";
          setDishes((current) =>
            current.map((dish) =>
              dish.id === record.menu_item_id ? { ...dish, today: isToday } : dish,
            ),
          );
        },
      )
      .subscribe();

    return () => {
      void supabaseClient.removeChannel(menuChannel);
    };
  }, [currentRestaurant?.id, currentRestaurant?.is_suspended, menuId, showRestaurateur]);

  const visibleRestaurants = useMemo(
    () =>
      restaurants.filter(
        (restaurant) =>
          `${restaurant.name} ${restaurant.address}`
            .toLowerCase()
            .includes(search.toLowerCase()) &&
          (filter === "all" || restaurant.status === filter) &&
          (filter === "all" || !restaurant.is_suspended),
      ),
    [filter, restaurants, search],
  );
  const homeVisibleRestaurants = useMemo(() => {
    const query = homeRestaurantSearch.trim().toLowerCase();
    return restaurants.filter((restaurant) => {
      if (restaurant.is_suspended) return false;
      return !query || restaurant.name.toLowerCase().includes(query);
    });
  }, [homeRestaurantSearch, restaurants]);
  const toggleRestaurantLike = async (
    event: ReactMouseEvent<HTMLButtonElement>,
    restaurant: Restaurant,
  ) => {
    event.stopPropagation();
    const client = supabase;
    if (!client || !publicLikeVisitorId) {
      setRestaurantLikeError(
        "Impossible d’enregistrer votre mention J’aime : connexion à la base de données indisponible.",
      );
      return;
    }
    if (pendingRestaurantLikeIds.includes(restaurant.id)) return;

    const previous = restaurantLikeStats[restaurant.id] ?? {
      count: 0,
      liked: false,
    };
    const nextLiked = !previous.liked;
    if (nextLiked) {
      setLikeAnimation((current) => ({
        restaurantId: restaurant.id,
        key: (current?.key ?? 0) + 1,
      }));
    }
    setRestaurantLikeError("");
    setPendingRestaurantLikeIds((current) => [...current, restaurant.id]);
    setRestaurantLikeStats((current) => ({
      ...current,
      [restaurant.id]: {
        count: Math.max(0, previous.count + (nextLiked ? 1 : -1)),
        liked: nextLiked,
      },
    }));

    try {
      const { data, error: toggleError } = await client.rpc(
        "toggle_restaurant_like",
        {
          p_restaurant_id: restaurant.id,
          p_visitor_id: publicLikeVisitorId,
        },
      );
      if (toggleError) throw toggleError;
      if (!Array.isArray(data) || data.length !== 1) {
        throw new Error("La réponse de la base de données est invalide.");
      }

      const rawResult: unknown = data[0];
      if (typeof rawResult !== "object" || rawResult === null || Array.isArray(rawResult)) {
        throw new Error("La réponse de la base de données est invalide.");
      }
      const result = rawResult as Record<string, unknown>;
      const count = Number(result.like_count);
      const liked = result.liked;
      if (
        !Number.isSafeInteger(count) ||
        count < 0 ||
        typeof liked !== "boolean"
      ) {
        throw new Error("Le nombre de mentions J’aime reçu est invalide.");
      }
      setRestaurantLikeStats((current) => ({
        ...current,
        [restaurant.id]: { count, liked },
      }));
    } catch (toggleError) {
      setRestaurantLikeStats((current) => ({
        ...current,
        [restaurant.id]: previous,
      }));
      setRestaurantLikeError(
        `Impossible d’enregistrer votre mention J’aime : ${
          toggleError instanceof Error ? toggleError.message : "erreur inconnue"
        }`,
      );
    } finally {
      setPendingRestaurantLikeIds((current) =>
        current.filter((id) => id !== restaurant.id),
      );
    }
  };
  const openAdd = () => {
    setForm(emptyForm);
    setSelected(null);
    setModal("add");
  };
  const openEdit = (restaurant: Restaurant) => {
    setSelected(restaurant);
    setForm({
      name: restaurant.name,
      phone: restaurant.phone,
      address: restaurant.address,
      position: getRestaurantMapUrl(restaurant.position, restaurant.address),
      email: restaurant.email,
      photo_url: restaurant.photo_url,
      password: "",
    });
    setModal("edit");
  };
  const openDetails = async (restaurant: Restaurant) => {
    setSelected(restaurant);
    setPublicMenuDishes([]);
    setCartItems([]);
    setCustomerName("");
    setCustomerPhone("");
    setIsDeliverySelected(false);
    setDeliveryAddress("");
    setOrderNotes("");
    setOrderSuccess("");
    setOrderError("");
    setIsPublicMenuLoading(Boolean(supabase));
    setModal("details");
    requestAnimationFrame(() => {
      document
        .getElementById("public-restaurant-menu")
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
    if (!supabase) {
      setIsPublicMenuLoading(false);
      return;
    }
    const cachedMenuId = menuIdCache.get(restaurant.id);
    const { data: queriedMenu } = cachedMenuId
      ? { data: { id: cachedMenuId } }
      : await supabase
          .from("menus")
          .select("id")
          .eq("restaurant_id", restaurant.id)
          .eq("is_active", true)
          .maybeSingle();
    const menu = queriedMenu;
    if (!menu) {
      setIsPublicMenuLoading(false);
      return;
    }
    menuIdCache.set(restaurant.id, menu.id);
    const [{ data: items }, { data: todayItems }] = await Promise.all([
      supabase
        .from("menu_items")
        .select("id, name, description, price, image_url, is_available")
        .eq("menu_id", menu.id)
        .order("created_at", { ascending: true }),
      supabase
        .from("restaurant_menu_days")
        .select("menu_item_id")
        .eq("restaurant_id", restaurant.id)
        .eq("menu_date", new Date().toISOString().slice(0, 10)),
    ]);
    const todayIds = new Set(
      (todayItems ?? []).map((item) => item.menu_item_id),
    );
    setPublicMenuDishes(
      (items ?? [])
        .filter((item) => todayIds.has(item.id))
        .map((item) => ({
          id: item.id,
          menuId: menu.id,
          name: item.name,
          description: item.description ?? "",
          price: Number(item.price),
          photo_url: item.image_url ?? "",
          available: item.is_available,
          today: true,
        })),
    );
      setIsPublicMenuLoading(false);
  };
  const openPublicMenu = (restaurant: Restaurant) => {
    if (restaurant.status !== "open" || restaurant.is_suspended) return;
    const publicPath = getRestaurantPublicPath(restaurant);
    if (window.location.pathname !== publicPath) {
      window.history.pushState(
        { publicRestaurantId: restaurant.id },
        "",
        publicPath,
      );
    }
    void openDetails(restaurant);
  };
  useEffect(() => {
    const restaurantId = Number(
      new URLSearchParams(window.location.search).get("restaurant_id"),
    );
    if (!restaurantId || isLoading) return;

    const restaurant = restaurants.find((item) => item.id === restaurantId);
    if (!restaurant || restaurant.is_suspended) {
      return;
    }

    window.history.replaceState({}, "", window.location.pathname);
    void openDetails(restaurant);
  }, [isLoading, restaurants]);
  useEffect(() => {
    const syncPublicRestaurantRoute = () => {
      const match = window.location.pathname.match(/^\/restaurants\/(\d+)\/?$/);
      if (!match) {
        if (modal === "details" && !showRestaurateur) setModal(null);
        return;
      }

      const restaurantId = Number(match[1]);
      const restaurant = restaurants.find((item) => item.id === restaurantId);
      if (restaurant && restaurant.status === "open" && !restaurant.is_suspended) {
        void openDetails(restaurant);
      } else {
        setModal(null);
      }
    };

    window.addEventListener("popstate", syncPublicRestaurantRoute);
    return () => window.removeEventListener("popstate", syncPublicRestaurantRoute);
  }, [modal, restaurants, showRestaurateur]);
  useEffect(() => {
    if (
      showHome &&
      modal !== "details" &&
      /^\/restaurants\/\d+\/?$/.test(window.location.pathname)
    ) {
      window.history.replaceState({}, "", "/");
    }
  }, [modal, showHome]);
  const addToCart = (dish: Dish) => {
    if ((selected?.subscription_plan ?? "visibility") === "visibility") {
      setOrderError("La commande en ligne n’est pas disponible pour ce restaurant.");
      return;
    }
    setOrderSuccess("");
    setOrderError("");
    shouldScrollToOrderForm.current = true;
    setCartItems((current) => {
      const existing = current.find((item) => item.id === dish.id);
      return existing
        ? current.map((item) =>
            item.id === dish.id ? { ...item, quantity: item.quantity + 1 } : item,
          )
        : [...current, { ...dish, quantity: 1 }];
    });
  };
  const updateCartQuantity = (dishId: number, change: number) => {
    setCartItems((current) =>
      current
        .map((item) =>
          item.id === dishId
            ? { ...item, quantity: item.quantity + change }
            : item,
        )
        .filter((item) => item.quantity > 0),
    );
  };
  const submitOrder = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!supabase || !selected || !cartItems.length) return;
    if ((selected.subscription_plan ?? "visibility") === "visibility") {
      setOrderError("La commande en ligne n’est pas disponible pour ce restaurant.");
      return;
    }

    const normalizedPhone = customerPhone.replace(/\s/g, "");
    if (!customerName.trim() || !normalizedPhone || (isDeliverySelected && !deliveryAddress.trim())) {
      setOrderError("Veuillez remplir tous les champs obligatoires.");
      return;
    }
    if (!/^7\d{8}$/.test(normalizedPhone)) {
      setOrderError("Le numéro doit commencer par 7 et contenir 9 chiffres, par exemple 7X XXX XX XX.");
      return;
    }

    setIsOrderSubmitting(true);
    setOrderError("");
    const dishesTotal = cartItems.reduce(
      (total, item) => total + item.price * item.quantity,
      0,
    );
    const deliveryFee = isDeliverySelected ? 500 : 0;
    const totalAmount = dishesTotal + deliveryFee;
    const { data: order, error: orderInsertError } = await supabase
      .from("orders")
      .insert({
        restaurant_id: selected.id,
        customer_name: customerName.trim(),
        customer_phone: normalizedPhone,
        delivery_address: isDeliverySelected ? deliveryAddress.trim() : null,
        notes: orderNotes.trim() || null,
        delivery_fee: deliveryFee,
        payment_method: "mobile",
        total_amount: totalAmount,
      })
      .select("id, status, total_amount, created_at, notes")
      .single();
    if (orderInsertError || !order) {
      setOrderError(
        orderInsertError?.message ?? "La commande n’a pas pu être envoyée.",
      );
      setIsOrderSubmitting(false);
      return;
    }

    const { error: itemsInsertError } = await supabase.from("order_items").insert(
      cartItems.map((item) => ({
        order_id: order.id,
        menu_item_id: item.id,
        quantity: item.quantity,
        unit_price: item.price,
      })),
    );
    if (itemsInsertError) {
      setOrderError(
        itemsInsertError.message ?? "Les plats de la commande n’ont pas pu être enregistrés.",
      );
      setIsOrderSubmitting(false);
      return;
    }

    const newOrderNumber = `SM-${String(order.id).padStart(4, "0")}`;
    localStorage.setItem("menu-sokone-last-order-number", newOrderNumber);
    setCartItems([]);
    setOrderNumber(newOrderNumber);
    setTrackingNumber(newOrderNumber);
    setTrackedOrder({
      id: order.id,
      restaurantName: selected.name,
      restaurantPhones: parsePhoneEntries(selected.phone).map(({ number }) => number),
      status: order.status ?? "En attente",
      total_amount: Number(order.total_amount ?? totalAmount),
      created_at: order.created_at ?? new Date().toISOString(),
      notes: orderNotes.trim() || null,
      rating: null,
      review: null,
      items: cartItems.map((item) => ({ name: item.name, quantity: item.quantity, unit_price: item.price })),
    });
    setNumberCopied(false);
    setTrackingPhone(normalizedPhone);
    setShowOrders(true);
    setModal(null);
    setIsOrderSubmitting(false);
  };
  const copyOrderNumber = async () => {
    if (!orderNumber) return;
    await navigator.clipboard.writeText(orderNumber);
    setNumberCopied(true);
  };
  const submitOrderRating = async () => {
    if (!supabase || !trackedOrder) return;
    if (trackedOrder.rating !== null || ratingSubmitted) {
      setTrackingError("Vous avez déjà donné votre avis pour cette commande.");
      return;
    }
    if (ratingValue === 0) {
      setTrackingError("Choisissez une note en étoiles avant d’envoyer votre avis.");
      return;
    }

    const { error: ratingError } = await supabase
      .from("orders")
      .update({
        rating: ratingValue,
        review: reviewText.trim() || null,
      })
      .eq("id", trackedOrder.id);

    if (ratingError) {
      setTrackingError(`Votre avis n’a pas pu être enregistré : ${ratingError.message}`);
      return;
    }

    setTrackedOrder((current) =>
      current
        ? {
            ...current,
            rating: ratingValue,
            review: reviewText.trim() || null,
          }
        : current,
    );
    setRatingSubmitted(true);
    setTrackingError("");
  };

  const trackOrder = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!supabase) return;
    const normalizedNumber = trackingNumber.trim().toUpperCase();
    const normalizedPhone = trackingPhone.replace(/\s/g, "");
    const orderId = Number(normalizedNumber.replace(/^SM-/, ""));
    if (!Number.isInteger(orderId) || orderId <= 0) {
      setTrackedOrder(null);
      setTrackingError("Entrez un numéro de commande valide, par exemple SM-2847.");
      return;
    }
    if (!/^7\d{8}$/.test(normalizedPhone)) {
      setTrackedOrder(null);
      setTrackingError("Entrez le numéro de téléphone utilisé pour la commande, avec 9 chiffres commençant par 7.");
      return;
    }

    setTrackingLoading(true);
    setTrackingError("");
    const { data, error: trackingQueryError } = await supabase
      .from("orders")
      .select("id, restaurant_id, status, total_amount, created_at, notes, rating, review")
      .eq("id", orderId)
      .eq("customer_phone", normalizedPhone)
      .maybeSingle();
    if (trackingQueryError || !data) {
      setTrackedOrder(null);
      setTrackingError("Aucune commande trouvée avec ce numéro.");
    } else {
      const { data: orderItems, error: itemsError } = await supabase
        .from("order_items")
        .select("menu_item_id, quantity, unit_price")
        .eq("order_id", data.id);
      if (itemsError) {
        setTrackedOrder(null);
        setTrackingError("Les détails de cette commande ne sont pas disponibles.");
        setTrackingLoading(false);
        return;
      }
      const menuItemIds = (orderItems ?? []).map((item) => item.menu_item_id);
      const { data: menuItems, error: menuItemsError } = menuItemIds.length
        ? await supabase.from("menu_items").select("id, name").in("id", menuItemIds)
        : { data: [], error: null };
      if (menuItemsError) {
        setTrackedOrder(null);
        setTrackingError("Les détails des plats ne sont pas disponibles.");
        setTrackingLoading(false);
        return;
      }
      const itemNames = new Map((menuItems ?? []).map((item) => [item.id, item.name]));
      const { data: restaurant } = await supabase
        .from("restaurants")
        .select("name, phone")
        .eq("id", data.restaurant_id)
        .maybeSingle();
      const nextRating = data.rating ? Number(data.rating) : null;
      setTrackedOrder({
        id: data.id,
        restaurantName: restaurant?.name ?? "Restaurant",
        restaurantPhones: parsePhoneEntries(restaurant?.phone ?? "").map(({ number }) => number),
        status: data.status,
        total_amount: Number(data.total_amount),
        created_at: data.created_at,
        notes: data.notes ?? null,
        rating: nextRating,
        review: data.review ?? null,
        items: (orderItems ?? []).map((item) => ({
          name: itemNames.get(item.menu_item_id) ?? "Plat",
          quantity: item.quantity,
          unit_price: Number(item.unit_price),
        })),
      });
      setRatingValue(nextRating ?? 0);
      setReviewText(data.review ?? "");
      setRatingSubmitted(Boolean(nextRating));
    }
    setTrackingLoading(false);
  };
  useEffect(() => {
    if (!supabase || !showOrders || !trackedOrder) return;
    const supabaseClient = supabase;
    const orderChannel = supabaseClient
      .channel(`order-status-live-sync-${trackedOrder.id}`)
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "orders",
          filter: `id=eq.${trackedOrder.id}`,
        },
        (payload) => {
          const record = payload.new as {
            id?: number;
            status?: string;
            total_amount?: number;
            created_at?: string;
          };
          if (record.id !== trackedOrder.id) return;
          setTrackedOrder((current) =>
            current
              ? {
                  ...current,
                  status: record.status ?? current.status,
                  total_amount: Number(record.total_amount ?? current.total_amount),
                  created_at: record.created_at ?? current.created_at,
                }
              : current,
          );
        },
      )
      .subscribe();

    return () => {
      void supabaseClient.removeChannel(orderChannel);
    };
  }, [showOrders, trackedOrder?.id]);
  useEffect(() => {
    if (!supabase || modal !== "details" || !selected || selected.status !== "open" || selected.is_suspended) return;
    const supabaseClient = supabase;
    const restaurant = selected;
    const publicChannel = supabaseClient
      .channel(`public-menu-live-sync-${restaurant.id}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "menu_items" },
        () => {
          void openDetails(restaurant);
        },
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "restaurant_menu_days",
          filter: `restaurant_id=eq.${restaurant.id}`,
        },
        () => {
          void openDetails(restaurant);
        },
      )
      .subscribe();

    return () => {
      void supabaseClient.removeChannel(publicChannel);
    };
  }, [modal, selected?.id, selected?.status]);
  const saveRestaurant = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    const password =
      (
        event.currentTarget.querySelector(
          'input[type="password"]',
        ) as HTMLInputElement | null
      )?.value.trim() ?? form.password;
    const { password: _formPassword, ...restaurantFields } = form;
    restaurantFields.name = restaurantFields.name.trim();
    restaurantFields.phone = restaurantFields.phone.trim();
    restaurantFields.address = restaurantFields.address.trim();
    restaurantFields.position = restaurantFields.position.trim();
    restaurantFields.email = restaurantFields.email.trim().toLowerCase();
    if (
      !restaurantFields.name ||
      !restaurantFields.phone ||
      !restaurantFields.address ||
      !restaurantFields.email
    ) {
      setError(
        "Veuillez renseigner tous les champs obligatoires du restaurant.",
      );
      return;
    }
    const photoInput = event.currentTarget.querySelector(
      'input[type="file"]',
    ) as HTMLInputElement | null;
    const photoFile = photoInput?.files?.[0];
    const existingPhotoUrl = selected?.photo_url ?? restaurantFields.photo_url ?? "";
    if (photoFile) {
      try {
        restaurantFields.photo_url = await readOptimizedImage(photoFile, 800);
      } catch (imageError) {
        setError(
          `Impossible de préparer la photo du restaurant : ${
            imageError instanceof Error ? imageError.message : "image invalide"
          }`,
        );
        return;
      }
    } else {
      restaurantFields.photo_url = existingPhotoUrl;
    }
    if (modal === "edit" && selected) {
      if (supabase) {
        const { error: updateError } = await supabase
          .from("restaurants")
          .update({
            name: restaurantFields.name,
            phone: restaurantFields.phone,
            address: restaurantFields.address,
            position: restaurantFields.position,
            owner_email: restaurantFields.email,
            photo_url: restaurantFields.photo_url,
          })
          .eq("id", selected.id);
        if (updateError) {
          setError(`Modification impossible : ${updateError.message}`);
          return;
        }
      }
      setRestaurants((current) =>
        current.map((restaurant) =>
          restaurant.id === selected.id
            ? { ...restaurant, ...restaurantFields }
            : restaurant,
        ),
      );
      if (password) {
        await persistRestaurantCredentials(restaurantFields.email, password, selected.id);
      }
    } else if (supabase) {
      const { data, error: insertError } = await supabase
        .from("restaurants")
        .insert({
          name: restaurantFields.name,
          phone: restaurantFields.phone,
          address: restaurantFields.address,
          position: restaurantFields.position,
          owner_email: restaurantFields.email,
          photo_url: restaurantFields.photo_url,
          status: "Ouvert",
          is_suspended: false,
          featured_dish: "",
          tag: "Nouveau",
        })
        .select(
          "id, name, status, is_suspended, phone, address, position, owner_email, photo_url, created_at",
        )
        .single();
      if (insertError || !data) {
        setError(
          `Création impossible : ${insertError?.message ?? "réponse Supabase vide"}`,
        );
        return;
      }
      const createdRestaurant = {
        id: data.id,
        name: data.name,
        phone: data.phone ?? restaurantFields.phone,
        address: data.address ?? restaurantFields.address,
        position: data.position ?? restaurantFields.position,
        email: data.owner_email ?? restaurantFields.email,
        photo_url: data.photo_url ?? restaurantFields.photo_url,
        status: "open" as const,
        is_suspended: data.is_suspended,
        joined: new Date(data.created_at).toLocaleDateString("fr-FR", {
          day: "2-digit",
          month: "long",
          year: "numeric",
        }),
      };
      setRestaurants((current) => [...current, createdRestaurant]);
      await persistRestaurantCredentials(restaurantFields.email, password, data.id);
    } else {
      const id = Date.now();
      setRestaurants((current) => [
        ...current,
        { ...restaurantFields, id, status: "open", is_suspended: false, joined: "Aujourd'hui" },
      ]);
      await persistRestaurantCredentials(restaurantFields.email, password, id);
    }
    setModal(null);
  };
  const toggleOpenStatus = async (restaurant: Restaurant) => {
    if (restaurant.is_suspended) return;
    const nextStatus = restaurant.status === "open" ? "closed" : "open";
    if (supabase) {
      const { error: statusError } = await supabase
        .from("restaurants")
        .update({ status: nextStatus === "open" ? "Ouvert" : "Fermé" })
        .eq("id", restaurant.id);
      if (statusError) {
        setError(`Statut impossible à modifier : ${statusError.message}`);
        return;
      }
    }
    const photoUrl = restaurant.photo_url || currentRestaurant?.photo_url || "";
    setRestaurants((current) =>
      current.map((item) =>
        item.id === restaurant.id
          ? { ...item, status: nextStatus, photo_url: item.photo_url || photoUrl }
          : item,
      ),
    );
    setCurrentRestaurant((current) =>
      current?.id === restaurant.id
        ? { ...current, status: nextStatus, photo_url: current.photo_url || photoUrl }
        : current,
    );
  };
  const handleSuspendRestaurant = async (restaurantId: number) => {
    const restaurant = restaurants.find((item) => item.id === restaurantId);
    if (!restaurant) return;
    const nextSuspended = !restaurant.is_suspended;
    if (supabase) {
      const { error: suspensionError } = await supabase
        .from("restaurants")
        .update({ is_suspended: nextSuspended })
        .eq("id", restaurantId);
      if (suspensionError) {
        setError(`Suspension impossible à modifier : ${suspensionError.message}`);
        return;
      }
    }
    setRestaurants((current) =>
      current.map((item) =>
        item.id === restaurantId ? { ...item, is_suspended: nextSuspended } : item,
      ),
    );
    setCurrentRestaurant((current) =>
      current?.id === restaurantId ? { ...current, is_suspended: nextSuspended } : current,
    );
    setSelected((current) =>
      current?.id === restaurantId ? { ...current, is_suspended: nextSuspended } : current,
    );
  };
  const deleteRestaurant = async (restaurant: Restaurant) => {
    if (!window.confirm(`Supprimer ${restaurant.name} ?`)) return;
    if (supabase) {
      const { error: deleteError } = await supabase
        .from("restaurants")
        .delete()
        .eq("id", restaurant.id);
      if (deleteError) {
        setError(`Suppression impossible : ${deleteError.message}`);
        return;
      }
    }
    setRestaurants((current) =>
      current.filter((item) => item.id !== restaurant.id),
    );
    setModal(null);
  };
  const openLogin = () => {
    setLoginEmail("");
    setLoginPassword("");
    setLoginError("");
    setShowLogin(true);
  };
  const handleLogin = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const email = normalizeRestaurantEmail(loginEmail);
    const providedPassword = loginPassword.trim();

    if (email === ADMIN_EMAIL && providedPassword === ADMIN_PASSWORD) {
      sessionStorage.setItem("sokone-admin-auth", "true");
      setIsAuthenticated(true);
      setCurrentRestaurant(null);
      setShowLogin(false);
      setShowHome(false);
      return;
    }

    let restaurantAccount = restaurantCredentials[email];
    if (!restaurantAccount && supabase) {
      const { data, error } = await supabase
        .from("restaurant_credentials")
        .select("password, restaurant_id")
        .eq("email", email)
        .maybeSingle();

      if (!error && data) {
        restaurantAccount = {
          password: data.password,
          restaurantId: Number(data.restaurant_id),
        };
        setRestaurantCredentials((current) => ({
          ...current,
          [email]: restaurantAccount!,
        }));
      }
    }

    if (restaurantAccount && providedPassword === restaurantAccount.password) {
      let resolvedRestaurant = supabase
        ? null
        : restaurants.find((item) => item.id === restaurantAccount.restaurantId) ?? null;
      if (supabase) {
        const { data, error } = await supabase
          .from("restaurants")
          .select("id, name, status, is_suspended, phone, address, position, owner_email, photo_url, subscription_plan, created_at")
          .eq("id", restaurantAccount.restaurantId)
          .maybeSingle();

        if (error) {
          setLoginError(`Impossible de vérifier l’état du compte : ${error.message}`);
          return;
        }

        if (data) {
          const freshRestaurant: Restaurant = {
            id: data.id,
            name: data.name,
            phone: data.phone ?? "+221 77 000 00 00",
            address: data.address ?? "Sokone, Sénégal",
            position: data.position ?? "14.0800, -16.3700",
            email: data.owner_email ?? "contact@menu-sokone.sn",
            photo_url: data.photo_url ?? "",
            status: data.status === "Ouvert" ? "open" : "closed",
            is_suspended: data.is_suspended,
            subscription_plan: data.subscription_plan === "success" || data.subscription_plan === "leader" ? data.subscription_plan : "visibility",
            joined: new Date(data.created_at).toLocaleDateString("fr-FR", {
              day: "2-digit",
              month: "long",
              year: "numeric",
            }),
          };
          resolvedRestaurant = freshRestaurant;
          setRestaurants((current) => {
            const existing = current.find((item) => item.id === data.id);
            return existing
              ? current.map((item) => (item.id === data.id ? { ...existing, ...freshRestaurant } : item))
              : [...current, freshRestaurant];
          });
        }
      }

      if (resolvedRestaurant) {
        setCurrentRestaurant(resolvedRestaurant);
        setIsAuthenticated(true);
        setShowLogin(false);
        setShowHome(false);
        setShowRestaurateur(true);
        return;
      }
    }

    setLoginError("Email ou mot de passe incorrect.");
  };
  const handleLogout = () => {
    sessionStorage.removeItem("sokone-admin-auth");
    setIsAuthenticated(false);
    setCurrentRestaurant(null);
    setShowRestaurateur(false);
    setShowHome(true);
  };
  const openDishForm = (dish?: Dish) => {
    setSelectedDish(dish ?? null);
    setDishForm(
      dish
        ? {
            name: dish.name,
            description: dish.description,
            price: String(dish.price),
            photo_url: dish.photo_url ?? "",
          }
          : { name: "", description: "", price: "", photo_url: "" },
    );
    setDishModal(dish ? "edit" : "add");
  };
  const saveDish = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSavingDish) return;
    const values = {
      name: dishForm.name.trim(),
      description: dishForm.description.trim(),
      price: Number(dishForm.price),
      image_url: dishForm.photo_url,
    };
    if (
      !values.name ||
      !dishForm.price.trim() ||
      !Number.isFinite(values.price) ||
      values.price < 0
    ) {
      setError("Veuillez renseigner le nom du plat et un prix valide.");
      return;
    }
    setError(null);
    setIsSavingDish(true);
    try {
      const photoInput = event.currentTarget.querySelector(
        'input[type="file"]',
      ) as HTMLInputElement | null;
      const photoFile = photoInput?.files?.[0];
      if (photoFile) {
        values.image_url = await readOptimizedImage(photoFile);
      }
      if (supabase && currentRestaurant) {
        const menu = menuId
          ? { id: menuId }
          : await ensureRestaurantMenu(currentRestaurant.id);
        if (!menu) throw new Error("menu principal indisponible");
        if (!menuId) setMenuId(menu.id);
        if (dishModal === "edit" && selectedDish) {
          const { error: updateError } = await supabase
            .from("menu_items")
            .update({ ...values })
            .eq("id", selectedDish.id)
            .eq("menu_id", menu.id);
          if (updateError) {
            setError(`Modification du plat impossible : ${updateError.message}`);
            return;
          }
          setDishes((current) =>
            current.map((dish) =>
              dish.id === selectedDish.id
                ? { ...dish, ...values, photo_url: values.image_url }
                : dish,
            ),
          );
        } else {
          const { data, error: insertError } = await supabase
            .from("menu_items")
            .insert({ ...values, menu_id: menu.id, is_available: true })
            .select("id, name, description, price, image_url, is_available")
            .single();
          if (insertError || !data) {
            setError(
              `Ajout du plat impossible : ${insertError?.message ?? "réponse Supabase vide"}`,
            );
            return;
          }
          setDishes((current) => [
            ...current,
            {
              id: data.id,
              menuId: menu.id,
              name: data.name,
              description: data.description ?? "",
              price: Number(data.price),
              photo_url: data.image_url ?? values.image_url,
              available: data.is_available,
              today: false,
            },
          ]);
        }
      } else if (dishModal === "edit" && selectedDish) {
        setDishes((current) =>
          current.map((dish) =>
            dish.id === selectedDish.id
              ? { ...dish, ...values, photo_url: values.image_url }
              : dish,
          ),
        );
      } else {
        setDishes((current) => [
          ...current,
          {
            ...values,
            id: Date.now(),
            photo_url: values.image_url,
            available: true,
            today: false,
          },
        ]);
      }
      setDishModal(null);
    } catch (saveError) {
      setError(
        `Enregistrement du plat impossible : ${saveError instanceof Error ? saveError.message : "erreur inconnue"}`,
      );
    } finally {
      setIsSavingDish(false);
    }
  };
  const toggleDish = async (dish: Dish) => {
    const available = !dish.available;
    if (supabase && dish.menuId) {
      const { error: updateError } = await supabase
        .from("menu_items")
        .update({ is_available: available })
        .eq("id", dish.id)
        .eq("menu_id", dish.menuId);
      if (updateError) {
        setError(
          `Disponibilité impossible à modifier : ${updateError.message}`,
        );
        return;
      }
    }
    setDishes((current) =>
      current.map((item) =>
        item.id === dish.id ? { ...item, available } : item,
      ),
    );
  };
  const toggleToday = async (dish: Dish) => {
    if (supabase && currentRestaurant && dish.menuId) {
      const today = new Date().toISOString().slice(0, 10);
      if (dish.today) {
        const { error: deleteError } = await supabase
          .from("restaurant_menu_days")
          .delete()
          .eq("restaurant_id", currentRestaurant.id)
          .eq("menu_item_id", dish.id)
          .eq("menu_date", today);
        if (deleteError) {
          setError(
            `Retrait du menu du jour impossible : ${deleteError.message}`,
          );
          return;
        }
      } else {
        const { error: insertError } = await supabase
          .from("restaurant_menu_days")
          .insert({
            restaurant_id: currentRestaurant.id,
            menu_item_id: dish.id,
            menu_date: today,
          });
        if (insertError) {
          setError(`Ajout au menu du jour impossible : ${insertError.message}`);
          return;
        }
      }
    }
    setDishes((current) =>
      current.map((item) =>
        item.id === dish.id ? { ...item, today: !item.today } : item,
      ),
    );
  };
  const deleteDish = async (dish: Dish) => {
    if (!window.confirm(`Supprimer ${dish.name} ?`)) return;
    if (supabase && dish.menuId) {
      const { error: deleteError } = await supabase
        .from("menu_items")
        .delete()
        .eq("id", dish.id)
        .eq("menu_id", dish.menuId);
      if (deleteError) {
        setError(`Suppression du plat impossible : ${deleteError.message}`);
        return;
      }
    }
    setDishes((current) => current.filter((item) => item.id !== dish.id));
  };
  const scrollToSection = (id: string) => {
    document
      .getElementById(id)
      ?.scrollIntoView({ behavior: "smooth", block: "start" });
    setMobileNav(false);
  };
  const openRestaurantProfile = () => {
    if (currentRestaurant) {
      openDetails(currentRestaurant);
      return;
    }
    scrollToSection("restaurant-identity");
  };

  if (isPublicInitialLoading) {
    return (
      <main className="restaurant-loading-page">
        <div className="restaurant-loading-orb restaurant-loading-orb-one" aria-hidden="true" />
        <div className="restaurant-loading-orb restaurant-loading-orb-two" aria-hidden="true" />
        <section className="restaurant-loading-content" aria-busy="true">
          <span className={`restaurant-loading-logo${siteSettings.logo_data ? " has-custom-logo" : ""}${isSiteSettingsLoading ? " site-brand-loading" : ""}`}>
            <SiteBrandIcon logoData={siteSettings.logo_data} isLoading={isSiteSettingsLoading} size={78} />
          </span>
          <h1>MENU RESTAURANT SOKONE</h1>
          <span className="restaurant-loading-spinner" aria-hidden="true" />
          <p className="restaurant-loading-message" aria-hidden="true">
            {typedLoadingMessage}
            <span className="restaurant-loading-caret" aria-hidden="true" />
          </p>
          <span className="sr-only" aria-live="polite" aria-atomic="true">
            {restaurantLoadingMessages[loadingMessageIndex]}
          </span>
        </section>
      </main>
    );
  }

  if (showRestaurateur && isAuthenticated && currentRestaurant?.is_suspended) {
    const contactNumbers = parseSuspensionContacts(siteSettings.suspension_contact_numbers);
    const greeting = new Date().getHours() >= 18 ? "Bonsoir" : "Bonjour";
    return (
      <main className="suspension-page">
        <section className="suspension-card" aria-labelledby="suspension-title">
          <div className="suspension-brand">
            <span className={`home-brand-logo${isSiteSettingsLoading ? " site-brand-loading" : siteSettings.logo_data ? " has-custom-logo" : ""}`}>
              {isSiteSettingsLoading ? null : siteSettings.logo_data ? (
                <img className="site-brand-logo" src={siteSettings.logo_data} alt="Logo du site" />
              ) : (
                <Store size={19} aria-hidden="true" />
              )}
            </span>
            <span>MENU RESTAURANT SOKONE</span>
          </div>
          <div className="suspension-content">
            <p className="suspension-greeting">{greeting}, {currentRestaurant.name}</p>
            <h1 id="suspension-title">Compte suspendu</h1>
            <p>{siteSettings.suspension_message}</p>
            <div className="suspension-contact">
              {contactNumbers.length ? (
                <ul>
                  {contactNumbers.map((number) => (
                    <li key={number}>
                      <a href={`tel:${getTelephoneHref(number)}`}>{number}</a>
                    </li>
                  ))}
                </ul>
              ) : (
                <span>Aucun numéro de contact n’a encore été configuré.</span>
              )}
            </div>
          </div>
        </section>
      </main>
    );
  }

  if (showRestaurateur && isAuthenticated) {
    const restaurateur = currentRestaurant ?? restaurants[0];
    const todayDishes = dishes.filter((dish) => dish.today);
    const activeOrders = restaurantOrders.filter(
      (order) => order.status !== "Livrée" && order.status !== "Annulée",
    );
    const archivedOrders = restaurantOrders.filter(
      (order) => order.status === "Livrée" || order.status === "Annulée",
    );
    const filteredArchivedOrders = archivedOrders.filter((order) => {
      if (order.status !== "Livrée" && order.status !== "Annulée") return false;
      if (orderHistoryStatus === "delivered" && order.status !== "Livrée") return false;
      if (orderHistoryStatus === "cancelled" && order.status !== "Annulée") return false;
      const orderDate = new Date(order.created_at);
      const fromDate = orderHistoryStartDate ? new Date(`${orderHistoryStartDate}T00:00:00`) : null;
      const toDate = orderHistoryEndDate ? new Date(`${orderHistoryEndDate}T23:59:59`) : null;
      if (fromDate && orderDate < fromDate) return false;
      if (toDate && orderDate > toDate) return false;
      return true;
    });
    const renderOrderCard = (order: RestaurantOrder, isArchived = false) => (
      <article className={`restaurant-order-card ${isArchived ? `restaurant-order-archived restaurant-order-${order.status === "Livrée" ? "delivered" : "cancelled"}` : ""}`} key={order.id}>
        <div className="restaurant-order-heading">
          <div>
            <strong>{`SM-${String(order.id).padStart(4, "0")}`}</strong>
            <span>{new Date(order.created_at).toLocaleString("fr-FR")}</span>
          </div>
          {isArchived ? (
            <span className={`order-status-label order-status-${order.status === "Livrée" ? "delivered" : "cancelled"}`}>
              {order.status}
            </span>
          ) : (
            <div
              className="order-status-actions"
              role="group"
              aria-label={`Étapes de la commande SM-${String(order.id).padStart(4, "0")}`}
            >
              {orderProgressStatuses.map((status, statusIndex) => {
                const compactStatus =
                  status === "En attente"
                    ? "Attente"
                    : status === "En préparation"
                      ? "Prépar."
                      : status;
                const currentStatusIndex = orderProgressStatuses.findIndex(
                  (progressStatus) => progressStatus === order.status,
                );
                const isCurrentStatus = status === order.status;
                const isPastStatus = currentStatusIndex >= 0 && statusIndex < currentStatusIndex;
                return (
                  <button
                    className={`order-status-step-button${isCurrentStatus ? " is-current" : ""}${isPastStatus ? " is-past" : ""}`}
                    type="button"
                    key={status}
                    disabled={isPastStatus || isCurrentStatus || updatingOrderId !== null}
                    aria-current={isCurrentStatus ? "step" : undefined}
                    aria-label={`${isCurrentStatus ? "Statut actuel" : "Passer au statut"} : ${status}`}
                    onClick={() => updateOrderStatus(order.id, status)}
                  >
                    <span className="order-status-full-label">{status}</span>
                    <span className="order-status-compact-label" aria-hidden="true">{compactStatus}</span>
                  </button>
                );
              })}
              <button
                className="order-cancel-status-button"
                type="button"
                disabled={updatingOrderId !== null}
                aria-label={`Annuler la commande SM-${String(order.id).padStart(4, "0")}`}
                onClick={() => updateOrderStatus(order.id, "Annulée")}
              >
                <span className="order-status-full-label">Annuler</span>
                <span className="order-status-compact-label" aria-hidden="true">Annul.</span>
              </button>
            </div>
          )}
        </div>
        <div className="restaurant-order-details">
          <div><span>Client</span><strong>{order.customer_name}</strong></div>
          <div><span>Téléphone</span><strong>{order.customer_phone}</strong></div>
          <div><span>Livraison</span><strong>{order.delivery_address ? order.delivery_address : "À retirer sur place"}</strong></div>
          {order.notes && <div className="restaurant-order-note"><span>Note du client</span><strong>{order.notes}</strong></div>}
        </div>
        <div className="restaurant-order-total">Total : <strong>{order.total_amount.toLocaleString("fr-FR")} FCFA</strong></div>
      </article>
    );
    const accessibleRestaurantPages = subscriptionPageAccess[restaurateur?.subscription_plan ?? "visibility"];
    const effectiveRestaurantPage = accessibleRestaurantPages.includes(restaurantPage) ? restaurantPage : "menu";
    const renderRestaurantNav = (activePage: typeof restaurantPage) => (
      <aside className="restaurant-nav">
        <div className="workspace-label">ESPACE RESTAURATEUR</div>
        {accessibleRestaurantPages.includes("dashboard") && (
          <button className={`restaurant-nav-item ${activePage === "dashboard" ? "restaurant-nav-active" : ""}`} onClick={() => setRestaurantPage("dashboard")}><LayoutDashboard size={18} /> Tableau de bord</button>
        )}
        {accessibleRestaurantPages.includes("menu") && (
          <button className={`restaurant-nav-item ${activePage === "menu" ? "restaurant-nav-active" : ""}`} onClick={() => setRestaurantPage("menu")}><Utensils size={18} /> Mon menu</button>
        )}
        {accessibleRestaurantPages.includes("orders") && (
          <button className={`restaurant-nav-item ${activePage === "orders" ? "restaurant-nav-active" : ""}`} onClick={() => setRestaurantPage("orders")}><ShoppingBag size={18} /> Commande {activeOrders.length > 0 && <span className="orders-notification-badge">{activeOrders.length}</span>}</button>
        )}
        {accessibleRestaurantPages.includes("reviews") && (
          <button className={`restaurant-nav-item ${activePage === "reviews" ? "restaurant-nav-active" : ""}`} onClick={() => setRestaurantPage("reviews")}><ClipboardList size={18} /> Avis clients</button>
        )}
        {accessibleRestaurantPages.includes("expenses") && (
          <button className={`restaurant-nav-item ${activePage === "expenses" ? "restaurant-nav-active" : ""}`} onClick={() => setRestaurantPage("expenses")}><WalletCards size={18} /> Dépenses</button>
        )}
        {accessibleRestaurantPages.includes("debts") && (
          <button className={`restaurant-nav-item ${activePage === "debts" ? "restaurant-nav-active" : ""}`} onClick={() => setRestaurantPage("debts")}><WalletCards size={18} /> Dettes</button>
        )}
        <button className="restaurant-nav-item restaurant-nav-logout" onClick={handleLogout}><LogOut size={18} /> Se déconnecter</button>
      </aside>
    );
    if (effectiveRestaurantPage === "dashboard") {
      const today = new Date();
      const defaultStart = new Date(today);
      const defaultEnd = new Date(today);
      defaultStart.setDate(defaultStart.getDate() - 6);
      defaultStart.setHours(0, 0, 0, 0);
      defaultEnd.setHours(23, 59, 59, 0);
      const hasCustomDashboardFilter =
        dashboardStartDate !== defaultStart.toISOString().slice(0, 10) ||
        dashboardEndDate !== defaultEnd.toISOString().slice(0, 10);
      const normalizedStart = dashboardStartDate ? new Date(`${dashboardStartDate}T00:00:00`) : null;
      const normalizedEnd = dashboardEndDate ? new Date(`${dashboardEndDate}T23:59:59`) : null;
      const isDateInRange = (value: string | null | undefined) => {
        if (!value) return false;
        const date = new Date(value);
        if (Number.isNaN(date.getTime())) return false;
        if (normalizedStart && date < normalizedStart) return false;
        if (normalizedEnd && date > normalizedEnd) return false;
        return true;
      };
      const filteredOrders = restaurantOrders.filter((order) => isDateInRange(order.created_at));
      const filteredDebts = restaurantDebts.filter((debt) => {
        const dateValue = debt.status === "Payée" ? debt.paid_at ?? debt.created_at : debt.created_at;
        return isDateInRange(dateValue);
      });
      const confirmedOrders = filteredOrders.filter((order) => order.status === "Confirmée");
      const deliveredOrders = filteredOrders.filter((order) => order.status === "Livrée");
      const cancelledOrders = filteredOrders.filter((order) => order.status === "Annulée");
      const confirmedRevenue = confirmedOrders.reduce((total, order) => total + order.total_amount, 0);
      const paidDebtRevenue = filteredDebts.filter((debt) => debt.status === "Payée").reduce((total, debt) => total + debt.amount, 0);
      const turnover = confirmedRevenue + paidDebtRevenue;
      const averageRating = restaurantReviews.length
        ? restaurantReviews.reduce((total, review) => total + review.rating, 0) / restaurantReviews.length
        : null;
      const totalExpenses = restaurantExpenses.reduce((total, expense) => total + expense.amount, 0);
      const unpaidDebts = restaurantDebts.filter((debt) => debt.status === "À payer");
      const dueDateToday = new Date();
      dueDateToday.setHours(0, 0, 0, 0);
      const debtsDue = unpaidDebts.filter(
        (debt) => new Date(`${debt.debt_date}T00:00:00`) <= dueDateToday,
      ).length;
      const dashboardMetrics = [
        {
          page: "orders",
          className: "dashboard-stat-revenue",
          icon: <CircleDollarSign size={20} />,
          label: "Chiffre d’affaires",
          value: `${turnover.toLocaleString("fr-FR")} FCFA`,
          note: "Commandes confirmées + dettes réglées",
        },
        {
          page: "orders",
          icon: <ClipboardList size={20} />,
          label: "Nombre de commandes",
          value: String(filteredOrders.length),
          note: "Commandes de la période sélectionnée",
        },
        {
          page: "orders",
          className: "dashboard-stat-confirmed",
          icon: <TrendingUp size={20} />,
          label: "Commandes livrées",
          value: String(deliveredOrders.length),
          note: `${deliveredOrders.reduce((total, order) => total + order.total_amount, 0).toLocaleString("fr-FR")} FCFA livrés`,
        },
        {
          page: "orders",
          className: "dashboard-stat-cancelled",
          icon: <X size={20} />,
          label: "Commandes annulées",
          value: String(cancelledOrders.length),
          note: "Commandes non finalisées",
        },
        {
          page: "dashboard",
          className: "dashboard-stat-likes",
          icon: <Heart size={20} fill="currentColor" />,
          label: "J’aime reçus",
          value: isRestaurantLikesLoading
            ? "—"
            : formatLikeCount(restaurantLikeStats[currentRestaurant?.id ?? -1]?.count ?? 0),
          note: restaurantLikeError
            ? "Compteur indisponible"
            : "J’aime reçus au total",
        },
        {
          page: "menu",
          icon: <Utensils size={20} />,
          label: "Nombre de plats",
          value: String(dishes.length),
          note: "Plats enregistrés dans le menu",
        },
        {
          page: "reviews",
          icon: <Star size={20} />,
          label: "Moyenne des avis",
          value: averageRating === null ? "—" : `${averageRating.toFixed(1)} / 5`,
          note: `${restaurantReviews.length} avis au total`,
        },
        {
          page: "expenses",
          icon: <WalletCards size={20} />,
          label: "Total des dépenses",
          value: `${totalExpenses.toLocaleString("fr-FR")} FCFA`,
          note: `${restaurantExpenses.length} dépense${restaurantExpenses.length === 1 ? "" : "s"} enregistrée${restaurantExpenses.length === 1 ? "" : "s"}`,
        },
        {
          page: "debts",
          icon: <WalletCards size={20} />,
          label: "Dettes en cours",
          value: String(unpaidDebts.length),
          note: "Dettes restant à régler",
        },
        {
          page: "debts",
          className: "dashboard-stat-cancelled",
          icon: <CalendarDays size={20} />,
          label: "Dettes à échéance",
          value: String(debtsDue),
          note: "À régler aujourd’hui ou en retard",
        },
      ] as const;
      const startDate = normalizedStart ?? new Date();
      const endDate = normalizedEnd ?? new Date();
      const dateSpan = Math.max(1, Math.ceil((endDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24)) + 1);
      const chartDays = Array.from({ length: dateSpan }, (_, index) => {
        const date = new Date(startDate);
        date.setHours(12, 0, 0, 0);
        date.setDate(date.getDate() + index);
        return date;
      });
      const chartValues = chartDays.map((date) => {
        const dayKey = date.toISOString().slice(0, 10);
        return filteredOrders.filter((order) => order.created_at.slice(0, 10) === dayKey).length;
      });
      const likeGrowthDays = restaurantLikeGrowth.map(
        ({ date }) => new Date(`${date}T12:00:00`),
      );
      const likeGrowthValues = restaurantLikeGrowth.map(({ count }) => count);
      const dashboardPhotoUrl =
        currentRestaurant?.photo_url ||
        restaurants.find((restaurant) => restaurant.id === currentRestaurant?.id)?.photo_url ||
        "";
      const dashboardRestaurant = currentRestaurant
        ? {
            ...currentRestaurant,
            photo_url: dashboardPhotoUrl,
          }
        : null;
      return (
        <main className="restaurant-space">
          <header className="restaurant-topbar"><div className="brand"><span className={`brand-mark${siteSettings.logo_data ? " has-custom-logo" : ""}${isSiteSettingsLoading ? " site-brand-loading" : ""}`}><SiteBrandIcon logoData={siteSettings.logo_data} isLoading={isSiteSettingsLoading} /></span><span>MENU RESTAURANT SOKONE</span></div></header>
          <div className="restaurant-layout">
            {renderRestaurantNav("dashboard")}
            <section className="restaurant-content restaurant-dashboard-content">
              {dashboardRestaurant && (
                <div style={{ display: "flex", flexDirection: "column", gap: 20, marginBottom: 20 }}>
                  <div style={{ overflow: "hidden", borderRadius: 26, background: "linear-gradient(135deg, #fff7ed 0%, #fff 100%)", border: "1px solid #fed7aa", boxShadow: "0 18px 40px rgba(251, 146, 60, 0.12)", minHeight: 340 }}>
                    <div style={{ width: "100%", height: 380, background: "linear-gradient(135deg, #fed7aa, #fdba74)", position: "relative" }}>
                      {dashboardPhotoUrl ? (
                        <img src={dashboardPhotoUrl} alt={dashboardRestaurant.name} decoding="async" style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
                      ) : (
                        <div style={{ width: "100%", height: "100%", display: "grid", placeItems: "center", color: "#7c2d12", fontWeight: 800, fontSize: 64 }}>
                          {dashboardRestaurant.name.charAt(0).toUpperCase()}
                        </div>
                      )}
                      <div style={{ position: "absolute", inset: 0, background: "linear-gradient(180deg, rgba(15, 23, 42, 0.06) 0%, rgba(15, 23, 42, 0.48) 100%)" }} />
                    </div>
                  </div>
                  <div style={{ overflow: "hidden", borderRadius: 24, background: "linear-gradient(135deg, #fff7ed 0%, #fff 100%)", border: "1px solid #fed7aa", boxShadow: "0 12px 30px rgba(251, 146, 60, 0.08)", padding: 18 }}>
                    <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 16 }}>
                      <div style={{ display: "flex", flexDirection: "column", gap: 6, flex: 1 }}>
                        <span style={{ fontSize: 11, letterSpacing: 1.5, textTransform: "uppercase", color: "#f97316", fontWeight: 700 }}>Restaurant</span>
                        <strong style={{ fontSize: 24, color: "#0f172a", lineHeight: 1.2 }}>{dashboardRestaurant.name}</strong>
                        <div style={{ display: "flex", alignItems: "center", gap: 8, color: "#475569", fontSize: 14 }}>
                          <MapPin size={15} color="#f97316" />
                          <span>{dashboardRestaurant.address}</span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => void toggleOpenStatus(dashboardRestaurant)}
                        disabled={dashboardRestaurant.is_suspended}
                        style={{
                          border: "none",
                          background: dashboardRestaurant.is_suspended
                            ? "#64748b"
                            : dashboardRestaurant.status === "open"
                              ? "linear-gradient(135deg, #22c55e, #16a34a)"
                              : "linear-gradient(135deg, #ef4444, #dc2626)",
                          color: "#fff",
                          borderRadius: 999,
                          padding: "10px 18px",
                          fontSize: 12,
                          fontWeight: 800,
                          letterSpacing: 0.6,
                          cursor: dashboardRestaurant.is_suspended ? "not-allowed" : "pointer",
                          boxShadow: "0 8px 18px rgba(15, 118, 110, 0.18)",
                          minWidth: 118,
                          textTransform: "uppercase",
                        }}
                      >
                        {dashboardRestaurant.is_suspended
                          ? "Suspendu par l’administration"
                          : dashboardRestaurant.status === "open"
                            ? "Ouvert"
                            : "Fermé"}
                      </button>
                    </div>
                    <div style={{ display: "flex", flexDirection: "column", gap: 8, color: "#475569", fontSize: 14, width: "100%", marginTop: 12 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <Phone size={15} color="#f97316" />
                        <span style={{ fontWeight: 600 }}>Téléphones</span>
                      </div>
                      <div style={{ display: "flex", flexDirection: "column", gap: 8, maxWidth: 360 }}>
                        {parsePhoneEntries(dashboardRestaurant.phone).length ? (
                          parsePhoneEntries(dashboardRestaurant.phone).map((phone, index) => (
                            <div key={`phone-entry-${index}`} style={{ display: "flex", alignItems: "center", gap: 8, border: "1px solid #fed7aa", borderRadius: 10, padding: "6px 10px", background: "#fff7ed" }}>
                              <span style={{ flex: 1, minWidth: 0 }}>{phone.number}</span>
                              <span style={{ fontSize: 11, fontWeight: 700, color: "#b45309", background: "#ffedd5", borderRadius: 999, padding: "3px 8px" }}>
                                {formatPhoneOperatorLabel(phone.operator)}
                              </span>
                            </div>
                          ))
                        ) : (
                          <span>Aucun numéro enregistré.</span>
                        )}
                        <button
                          type="button"
                          onClick={() => setIsPhoneManagerOpen(true)}
                          style={{ alignSelf: "flex-start", border: "1px solid #fdba74", background: "#fff7ed", color: "#9a4d00", borderRadius: 10, padding: "7px 10px", fontSize: 12, fontWeight: 700, cursor: "pointer" }}
                        >
                          Modifier les numéros
                        </button>
                      </div>
                    </div>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "flex-end", gap: 12, marginTop: 12 }}>
                    <div style={{ position: "relative" }}>
                      <button
                        type="button"
                        onClick={() => setIsDashboardFilterOpen((current) => !current)}
                        style={{
                          border: "1px solid #fdba74",
                          background: hasCustomDashboardFilter ? "#f97316" : "#fff7ed",
                          color: hasCustomDashboardFilter ? "#fff" : "#9a4d00",
                          borderRadius: 10,
                          padding: "8px 12px",
                          fontSize: 12,
                          fontWeight: 700,
                          cursor: "pointer",
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 8,
                        }}
                      >
                        <CalendarDays size={14} />
                        {hasCustomDashboardFilter ? "Réinitialiser le filtre" : "Filtrer"}
                      </button>
                      {isDashboardFilterOpen && (
                        <div
                          onMouseDown={(event) => event.stopPropagation()}
                          style={{ position: "absolute", right: 0, top: "calc(100% + 8px)", background: "#fff", border: "1px solid #fed7aa", borderRadius: 14, boxShadow: "0 16px 32px rgba(15, 23, 42, 0.12)", padding: 12, minWidth: 280, zIndex: 30 }}
                        >
                          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                            <label style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: 12, color: "#475569" }}>
                              <span>Du</span>
                              <input type="date" value={dashboardStartDate} onChange={(event) => setDashboardStartDate(event.target.value)} style={{ border: "1px solid #fed7aa", borderRadius: 10, padding: "8px 10px", background: "#fff" }} />
                            </label>
                            <label style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: 12, color: "#475569" }}>
                              <span>Au</span>
                              <input type="date" value={dashboardEndDate} onChange={(event) => setDashboardEndDate(event.target.value)} style={{ border: "1px solid #fed7aa", borderRadius: 10, padding: "8px 10px", background: "#fff" }} />
                            </label>
                            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                              <button
                                type="button"
                                onClick={() => {
                                  const start = new Date();
                                  start.setDate(start.getDate() - 6);
                                  start.setHours(0, 0, 0, 0);
                                  const end = new Date();
                                  end.setHours(23, 59, 59, 0);
                                  setDashboardStartDate(start.toISOString().slice(0, 10));
                                  setDashboardEndDate(end.toISOString().slice(0, 10));
                                  setIsDashboardFilterOpen(false);
                                }}
                                style={{ border: "1px solid #e2e8f0", background: "#fff", color: "#334155", borderRadius: 10, padding: "8px 10px", fontSize: 12, fontWeight: 700, cursor: "pointer" }}
                              >
                                7 derniers jours
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  if (hasCustomDashboardFilter) {
                                    const start = new Date();
                                    start.setDate(start.getDate() - 6);
                                    start.setHours(0, 0, 0, 0);
                                    const end = new Date();
                                    end.setHours(23, 59, 59, 0);
                                    setDashboardStartDate(start.toISOString().slice(0, 10));
                                    setDashboardEndDate(end.toISOString().slice(0, 10));
                                  }
                                  setIsDashboardFilterOpen(false);
                                }}
                                style={{ border: "1px solid #fdba74", background: "#f97316", color: "#fff", borderRadius: 10, padding: "8px 10px", fontSize: 12, fontWeight: 700, cursor: "pointer" }}
                              >
                                {hasCustomDashboardFilter ? "Réinitialiser" : "Appliquer"}
                              </button>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                  {isPhoneManagerOpen && (
                    <div
                      role="dialog"
                      aria-modal="true"
                      onClick={() => setIsPhoneManagerOpen(false)}
                      style={{ position: "fixed", inset: 0, background: "rgba(15, 23, 42, 0.45)", display: "grid", placeItems: "center", zIndex: 1000, padding: 16 }}
                    >
                      <div
                        onClick={(event) => event.stopPropagation()}
                        style={{ width: "min(520px, 100%)", background: "#fff", borderRadius: 18, border: "1px solid #fed7aa", boxShadow: "0 18px 50px rgba(15, 23, 42, 0.18)", padding: 18 }}
                      >
                        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, marginBottom: 14 }}>
                          <div>
                            <div style={{ fontSize: 11, letterSpacing: 1.2, textTransform: "uppercase", color: "#f97316", fontWeight: 700 }}>Téléphones</div>
                            <strong style={{ fontSize: 20, color: "#0f172a" }}>Gérer les numéros</strong>
                          </div>
                          <button
                            type="button"
                            onClick={() => setIsPhoneManagerOpen(false)}
                            style={{ width: 32, height: 32, borderRadius: 10, border: "1px solid #fed7aa", background: "#fff7ed", color: "#9a4d00", cursor: "pointer", fontWeight: 700 }}
                            aria-label="Fermer"
                          >
                            ×
                          </button>
                        </div>
                        <div style={{ display: "flex", flexDirection: "column", gap: 10, maxHeight: 360, overflowY: "auto" }}>
                          {restaurantPhoneNumbers.map((phone, index) => (
                            <div key={`phone-modal-${index}`} style={{ display: "flex", alignItems: "center", gap: 8 }}>
                              <input
                                value={phone.number}
                                onChange={(event) => {
                                  const nextPhones = [...restaurantPhoneNumbers];
                                  nextPhones[index] = { ...nextPhones[index], number: event.target.value };
                                  setRestaurantPhoneNumbers(nextPhones);
                                }}
                                placeholder="+221 ..."
                                style={{ flex: 1, minWidth: 0, border: "1px solid #fed7aa", borderRadius: 10, padding: "8px 10px", background: "#fff" }}
                              />
                              <select
                                value={phone.operator}
                                onChange={(event) => {
                                  const nextPhones = [...restaurantPhoneNumbers];
                                  nextPhones[index] = {
                                    ...nextPhones[index],
                                    operator: event.target.value as PhoneOperator,
                                  };
                                  setRestaurantPhoneNumbers(nextPhones);
                                }}
                                style={{ border: "1px solid #fed7aa", borderRadius: 10, padding: "8px 10px", background: "#fff", color: "#0f172a" }}
                              >
                                <option value="wave">Wave</option>
                                <option value="orange_money">Orange Money</option>
                              </select>
                              <button
                                type="button"
                                onClick={() => {
                                  const nextPhones = [...restaurantPhoneNumbers];
                                  nextPhones.splice(index, 1);
                                  setRestaurantPhoneNumbers(nextPhones.length ? nextPhones : [{ number: "", operator: "wave" }]);
                                }}
                                aria-label="Supprimer ce numéro"
                                style={{ width: 30, height: 30, borderRadius: 8, border: "1px solid #fdba74", background: "#fff7ed", color: "#9a4d00", fontSize: 18, fontWeight: 700, cursor: "pointer" }}
                              >
                                −
                              </button>
                            </div>
                          ))}
                        </div>
                        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginTop: 14 }}>
                          <button
                            type="button"
                            onClick={addPhoneField}
                            style={{ border: "1px solid #fdba74", background: "#fff7ed", color: "#9a4d00", borderRadius: 10, padding: "8px 10px", fontSize: 12, fontWeight: 700, cursor: "pointer" }}
                          >
                            + Ajouter un numéro
                          </button>
                          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                            <button
                              type="button"
                              onClick={() => setIsPhoneManagerOpen(false)}
                              style={{ border: "1px solid #e2e8f0", background: "#fff", color: "#334155", borderRadius: 10, padding: "8px 12px", fontSize: 12, fontWeight: 700, cursor: "pointer" }}
                            >
                              Fermer
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                void saveRestaurantPhoneNumbers();
                                setIsPhoneManagerOpen(false);
                              }}
                              style={{ border: "1px solid #fdba74", background: "#f97316", color: "#fff", borderRadius: 10, padding: "8px 12px", fontSize: 12, fontWeight: 700, cursor: "pointer" }}
                            >
                              Enregistrer
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}
              {error && <div className="notice notice-warning" role="alert">{error}</div>}
              <div className="dashboard-stats-grid">
                {dashboardMetrics.map((metric) => (
                  <button
                    className={`dashboard-stat-card dashboard-stat-link${"className" in metric ? ` ${metric.className}` : ""}`}
                    key={metric.label}
                    type="button"
                    aria-label={`${metric.label} : ${metric.value}. Ouvrir la section correspondante.`}
                    onClick={() => setRestaurantPage(metric.page)}
                  >
                    <div className="dashboard-stat-icon">{metric.icon}</div>
                    <div>
                      <span>{metric.label}</span>
                      <strong>{metric.value}</strong>
                      <small>{metric.note}</small>
                    </div>
                  </button>
                ))}
              </div>
              <section className="dashboard-chart-panel">
                <div className="dashboard-panel-heading">
                  <div>
                    <h2>Croissance des commandes</h2>
                    <p>Commandes par jour · période sélectionnée.</p>
                  </div>
                  <BarChart3 size={21} />
                </div>
                <AnalyticsLineChart
                  buckets={chartDays}
                  series={[{
                    label: dashboardRestaurant?.name ?? "Restaurant",
                    color: "#e36d38",
                    values: chartValues,
                  }]}
                  label="Croissance quotidienne des commandes du restaurant sur la période sélectionnée"
                  valueFormat="number"
                  bucketFormat="date"
                />
              </section>
              <section className="dashboard-chart-panel">
                <div className="dashboard-panel-heading">
                  <div>
                    <h2>Évolution des J’aime</h2>
                    <p>Total cumulé des J’aime sur la période sélectionnée.</p>
                  </div>
                  <Heart size={21} />
                </div>
                {isRestaurantLikeGrowthLoading ? (
                  <LoadingIndicator label="Chargement de l’évolution des J’aime..." />
                ) : restaurantLikeGrowthError ? (
                  <p className="notice notice-warning" role="alert">
                    {restaurantLikeGrowthError}
                  </p>
                ) : restaurantLikeGrowth.length ? (
                  <AnalyticsLineChart
                    buckets={likeGrowthDays}
                    series={[{
                      label: "J’aime cumulés",
                      color: "#e11d48",
                      values: likeGrowthValues,
                    }]}
                    label="Évolution du nombre total de J’aime reçus par jour sur la période sélectionnée"
                    valueFormat="number"
                    bucketFormat="date"
                    numberUnit={{ singular: "J’aime", plural: "J’aime" }}
                  />
                ) : (
                  <p className="empty-state">
                    Aucune donnée de J’aime disponible sur cette période.
                  </p>
                )}
              </section>
            </section>
          </div>
        </main>
      );
    }
    if (effectiveRestaurantPage === "debts") {
      const unpaidDebts = restaurantDebts.filter((debt) => debt.status === "À payer");
      const paidDebts = restaurantDebts.filter((debt) => debt.status === "Payée");
      const filteredPaidDebts = paidDebts.filter((debt) => {
        if (debtHistoryType !== "all" && debt.debt_type !== debtHistoryType) return false;
        if (!debt.paid_at) return false;
        const paidDate = new Date(`${debt.paid_at}T12:00:00`);
        const fromDate = debtHistoryStartDate ? new Date(`${debtHistoryStartDate}T00:00:00`) : null;
        const toDate = debtHistoryEndDate ? new Date(`${debtHistoryEndDate}T23:59:59`) : null;
        if (fromDate && paidDate < fromDate) return false;
        if (toDate && paidDate > toDate) return false;
        return true;
      });
      const unpaidTotal = unpaidDebts.reduce((total, debt) => total + debt.amount, 0);
      const renderDebtItem = (debt: RestaurantDebt, isHistory = false) => (
        <article className={`expense-item debt-item ${isHistory ? "debt-paid" : "debt-unpaid"}`} key={debt.id}>
          <div className="debt-item-main">
            <strong>{debt.creditor}</strong>
            <span>{debt.debt_type} · Échéance {new Date(`${debt.debt_date}T12:00:00`).toLocaleDateString("fr-FR")}</span>
            {debt.description && <small>{debt.description}</small>}
            {isHistory && debt.paid_at && <small className="debt-paid-date">Réglée le {new Date(debt.paid_at).toLocaleDateString("fr-FR")}</small>}
          </div>
          <div className="debt-item-right">
            <b>{debt.amount.toLocaleString("fr-FR")} FCFA</b>
            {!isHistory && <button type="button" className="debt-status-button" onClick={() => updateDebtStatus(debt.id, "Payée")}>Marquer payée</button>}
          </div>
        </article>
      );
      return (
        <main className="restaurant-space">
          <header className="restaurant-topbar"><div className="brand"><span className={`brand-mark${siteSettings.logo_data ? " has-custom-logo" : ""}${isSiteSettingsLoading ? " site-brand-loading" : ""}`}><SiteBrandIcon logoData={siteSettings.logo_data} isLoading={isSiteSettingsLoading} /></span><span>MENU RESTAURANT SOKONE</span></div></header>
          <div className="restaurant-layout">
            {renderRestaurantNav("debts")}
            <section className="restaurant-content restaurant-expenses-page-content">
              <div className="debt-page-actions" style={{ marginBottom: 16 }}><div className="expense-total-card debt-total-card"><span>Total à payer</span><strong>{unpaidTotal.toLocaleString("fr-FR")} FCFA</strong><small>{unpaidDebts.length} dette{unpaidDebts.length > 1 ? "s" : ""} en cours</small></div><button type="button" className="secondary-button debt-history-button" onClick={() => setDebtHistoryOpen(true)}><History size={16} /> Historique des dettes <span>{paidDebts.length}</span></button></div>
              {error && <div className="notice notice-warning" role="alert">{error}</div>}
              <div className="expenses-layout debts-layout">
                <form className="expense-form-panel" onSubmit={saveDebt}>
                  <h2>Nouvelle dette</h2>
                  <label>Créancier<input value={debtForm.creditor} onChange={(event) => setDebtForm((current) => ({ ...current, creditor: event.target.value }))} placeholder="Nom du fournisseur ou de la personne" required /></label>
                  <fieldset className="debt-type-fieldset">
                    <legend>Type de dette</legend>
                    <label className="debt-type-option"><input type="checkbox" checked={debtForm.debt_type === "Je dois"} onChange={() => setDebtForm((current) => ({ ...current, debt_type: "Je dois" }))} /> <span>Je dois</span></label>
                    <label className="debt-type-option"><input type="checkbox" checked={debtForm.debt_type === "On me doit"} onChange={() => setDebtForm((current) => ({ ...current, debt_type: "On me doit" }))} /> <span>On me doit</span></label>
                  </fieldset>
                  <label>Montant (FCFA)<input type="number" min="1" step="1" value={debtForm.amount} onChange={(event) => setDebtForm((current) => ({ ...current, amount: event.target.value }))} required /></label>
                  <label>Date limite de paiement<input type="date" value={debtForm.debt_date} onChange={(event) => setDebtForm((current) => ({ ...current, debt_date: event.target.value }))} required /></label>
                  <label>Description <span>(facultatif)</span><textarea value={debtForm.description} onChange={(event) => setDebtForm((current) => ({ ...current, description: event.target.value }))} rows={3} /></label>
                  <button className="primary-button" type="submit" disabled={isSavingDebt}>{isSavingDebt ? "Enregistrement..." : "Enregistrer la dette"}</button>
                </form>
                <div className="debt-lists">
                  <div className="expenses-list-panel debt-list-panel"><div className="debt-list-heading"><div><h2>À régler</h2><p>Les dettes encore ouvertes apparaissent ici.</p></div><span>{unpaidDebts.length}</span></div>{isDebtsLoading ? <LoadingIndicator label="Chargement des dettes..." /> : unpaidDebts.length ? unpaidDebts.map((debt) => renderDebtItem(debt)) : <p className="empty-state">Aucune dette à régler.</p>}</div>
                </div>
              </div>
              {debtHistoryOpen && <div className="modal-backdrop" role="presentation"><div className="modal-card debt-history-modal" role="dialog" aria-modal="true" aria-labelledby="debt-history-title"><div className="modal-header"><div><div className="eyebrow">ARCHIVES</div><h2 id="debt-history-title">Historique des dettes</h2></div><button className="close-button" type="button" onClick={() => setDebtHistoryOpen(false)} aria-label="Fermer"><X size={20} /></button></div><div className="debt-history-modal-body"><div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 12 }}>
                {[
                  { key: "all", label: "Tout" },
                  { key: "Je dois", label: "Je dois" },
                  { key: "On me doit", label: "On me doit" },
                ].map((filter) => (
                  <button
                    key={filter.key}
                    type="button"
                    className={debtHistoryType === filter.key ? "primary-button" : "secondary-button"}
                    onClick={() => setDebtHistoryType(filter.key as typeof debtHistoryType)}
                    style={{ padding: "8px 12px", fontSize: 13 }}
                  >
                    {filter.label}
                  </button>
                ))}
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 12, marginBottom: 12 }}>
                <label style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: 12, color: "#475569" }}>
                  <span>Du</span>
                  <input type="date" value={debtHistoryStartDate} onChange={(event) => setDebtHistoryStartDate(event.target.value)} style={{ border: "1px solid #fed7aa", borderRadius: 10, padding: "8px 10px", background: "#fff" }} />
                </label>
                <label style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: 12, color: "#475569" }}>
                  <span>Au</span>
                  <input type="date" value={debtHistoryEndDate} onChange={(event) => setDebtHistoryEndDate(event.target.value)} style={{ border: "1px solid #fed7aa", borderRadius: 10, padding: "8px 10px", background: "#fff" }} />
                </label>
              </div>
              <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: 12 }}>
                <button
                  type="button"
                  className="secondary-button"
                  onClick={() => {
                    const today = new Date();
                    today.setHours(0, 0, 0, 0);
                    const todayEnd = new Date();
                    todayEnd.setHours(23, 59, 59, 0);
                    setDebtHistoryType("all");
                    setDebtHistoryStartDate(today.toISOString().slice(0, 10));
                    setDebtHistoryEndDate(todayEnd.toISOString().slice(0, 10));
                  }}
                  style={{ padding: "8px 12px", fontSize: 13 }}
                >
                  Réinitialiser
                </button>
              </div>
              {isDebtsLoading ? <LoadingIndicator label="Chargement de l’historique..." /> : filteredPaidDebts.length ? filteredPaidDebts.map((debt) => renderDebtItem(debt, true)) : <p className="empty-state">Aucune dette payée pour cette période.</p>}</div></div></div>}
            </section>
          </div>
        </main>
      );
    }
    if (effectiveRestaurantPage === "reviews") {
      const defaultReviewsStart = new Date();
      defaultReviewsStart.setDate(defaultReviewsStart.getDate() - 29);
      defaultReviewsStart.setHours(0, 0, 0, 0);
      const defaultReviewsEnd = new Date();
      defaultReviewsEnd.setHours(23, 59, 59, 0);
      const hasCustomReviewsFilter =
        reviewsStartDate !== defaultReviewsStart.toISOString().slice(0, 10) ||
        reviewsEndDate !== defaultReviewsEnd.toISOString().slice(0, 10);
      const filteredReviews = restaurantReviews.filter((review) => {
        if (reviewsRatingFilter !== "all" && review.rating !== reviewsRatingFilter) return false;
        const reviewDate = new Date(`${review.created_at}T12:00:00`);
        const fromDate = reviewsStartDate ? new Date(`${reviewsStartDate}T00:00:00`) : null;
        const toDate = reviewsEndDate ? new Date(`${reviewsEndDate}T23:59:59`) : null;
        if (fromDate && reviewDate < fromDate) return false;
        if (toDate && reviewDate > toDate) return false;
        return true;
      });
      return (
        <main className="restaurant-space">
          <header className="restaurant-topbar">
            <div className="brand"><span className={`brand-mark${siteSettings.logo_data ? " has-custom-logo" : ""}${isSiteSettingsLoading ? " site-brand-loading" : ""}`}><SiteBrandIcon logoData={siteSettings.logo_data} isLoading={isSiteSettingsLoading} /></span><span>MENU RESTAURANT SOKONE</span></div>
          </header>
          <div className="restaurant-layout">
            {renderRestaurantNav("reviews")}
            <section className="restaurant-content restaurant-expenses-page-content">
              <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: 16 }}>
                <div style={{ position: "relative" }}>
                  <button
                    type="button"
                    onClick={() => setIsReviewsFilterOpen((current) => !current)}
                    style={{
                      border: "1px solid #fdba74",
                      background: hasCustomReviewsFilter || reviewsRatingFilter !== "all" ? "#f97316" : "#fff7ed",
                      color: hasCustomReviewsFilter || reviewsRatingFilter !== "all" ? "#fff" : "#9a4d00",
                      borderRadius: 10,
                      padding: "8px 12px",
                      fontSize: 12,
                      fontWeight: 700,
                      cursor: "pointer",
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 8,
                    }}
                  >
                    <CalendarDays size={14} />
                    {hasCustomReviewsFilter || reviewsRatingFilter !== "all" ? "Réinitialiser le filtre" : "Filtrer"}
                  </button>
                  {isReviewsFilterOpen && (
                    <div
                      onMouseDown={(event) => event.stopPropagation()}
                      style={{ position: "absolute", right: 0, top: "calc(100% + 8px)", background: "#fff", border: "1px solid #fed7aa", borderRadius: 14, boxShadow: "0 16px 32px rgba(15, 23, 42, 0.12)", padding: 12, minWidth: 300, zIndex: 30 }}
                    >
                      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                          {[
                            { key: "all", label: "Tout" },
                            { key: 5, label: "5★" },
                            { key: 4, label: "4★" },
                            { key: 3, label: "3★" },
                            { key: 2, label: "2★" },
                            { key: 1, label: "1★" },
                          ].map((filter) => (
                            <button
                              key={String(filter.key)}
                              type="button"
                              onClick={() => setReviewsRatingFilter(filter.key as typeof reviewsRatingFilter)}
                              style={{
                                border: "1px solid #fdba74",
                                background: reviewsRatingFilter === filter.key ? "#f97316" : "#fff7ed",
                                color: reviewsRatingFilter === filter.key ? "#fff" : "#9a4d00",
                                borderRadius: 999,
                                padding: "6px 10px",
                                fontSize: 12,
                                fontWeight: 700,
                                cursor: "pointer",
                              }}
                            >
                              {filter.label}
                            </button>
                          ))}
                        </div>
                        <label style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: 12, color: "#475569" }}>
                          <span>Du</span>
                          <input type="date" value={reviewsStartDate} onChange={(event) => setReviewsStartDate(event.target.value)} style={{ border: "1px solid #fed7aa", borderRadius: 10, padding: "8px 10px", background: "#fff" }} />
                        </label>
                        <label style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: 12, color: "#475569" }}>
                          <span>Au</span>
                          <input type="date" value={reviewsEndDate} onChange={(event) => setReviewsEndDate(event.target.value)} style={{ border: "1px solid #fed7aa", borderRadius: 10, padding: "8px 10px", background: "#fff" }} />
                        </label>
                        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                          <button
                            type="button"
                            onClick={() => {
                              const start = new Date();
                              start.setDate(start.getDate() - 29);
                              start.setHours(0, 0, 0, 0);
                              const end = new Date();
                              end.setHours(23, 59, 59, 0);
                              setReviewsRatingFilter("all");
                              setReviewsStartDate(start.toISOString().slice(0, 10));
                              setReviewsEndDate(end.toISOString().slice(0, 10));
                              setIsReviewsFilterOpen(false);
                            }}
                            style={{ border: "1px solid #e2e8f0", background: "#fff", color: "#334155", borderRadius: 10, padding: "8px 10px", fontSize: 12, fontWeight: 700, cursor: "pointer" }}
                          >
                            30 derniers jours
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (hasCustomReviewsFilter || reviewsRatingFilter !== "all") {
                                const start = new Date();
                                start.setDate(start.getDate() - 29);
                                start.setHours(0, 0, 0, 0);
                                const end = new Date();
                                end.setHours(23, 59, 59, 0);
                                setReviewsRatingFilter("all");
                                setReviewsStartDate(start.toISOString().slice(0, 10));
                                setReviewsEndDate(end.toISOString().slice(0, 10));
                              }
                              setIsReviewsFilterOpen(false);
                            }}
                            style={{ border: "1px solid #fdba74", background: "#f97316", color: "#fff", borderRadius: 10, padding: "8px 10px", fontSize: 12, fontWeight: 700, cursor: "pointer" }}
                          >
                            {hasCustomReviewsFilter || reviewsRatingFilter !== "all" ? "Réinitialiser" : "Appliquer"}
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
              {error && <div className="notice notice-warning" role="alert">{error}</div>}
              <div className="restaurant-review-list">
                {isReviewsLoading ? (
                  <LoadingIndicator label="Chargement des avis..." />
                ) : filteredReviews.length ? (
                  filteredReviews.map((review) => (
                    <article key={review.id} className="restaurant-review-card">
                      <div className="restaurant-review-stars" role="img" aria-label={`${review.rating} sur 5 étoiles`}>
                        {"★".repeat(review.rating)}{review.rating < 5 ? "☆".repeat(5 - review.rating) : ""}
                      </div>
                      <strong className="restaurant-review-dish">{review.dish_name}</strong>
                      <span className="restaurant-review-comment">{review.review || "Très bon, je recommande !"}</span>
                    </article>
                  ))
                ) : (
                  <p className="empty-state">Aucun avis client enregistré pour cette période.</p>
                )}
              </div>
            </section>
          </div>
        </main>
      );
    }
    if (effectiveRestaurantPage === "expenses") {
      const todayDate = new Date().toISOString().slice(0, 10);
      const todayExpenses = restaurantExpenses.filter(
        (expense) => expense.expense_date === todayDate,
      );
      const totalExpenses = todayExpenses.reduce((total, expense) => total + expense.amount, 0);
      const historyExpenses = isExpenseHistoryFilterApplied
        ? restaurantExpenses.filter((expense) => {
            const expenseDate = new Date(`${expense.expense_date}T12:00:00`);
            const startDate = new Date(`${expensesStartDate}T00:00:00`);
            const endDate = new Date(`${expensesEndDate}T23:59:59`);
            return expenseDate >= startDate && expenseDate <= endDate;
          })
        : restaurantExpenses;
      const totalExpenseHistory = historyExpenses.reduce(
        (total, expense) => total + expense.amount,
        0,
      );
      const recentExpenses = restaurantExpenses.slice(0, 5);
      return (
        <main className="restaurant-space">
          <header className="restaurant-topbar">
            <div className="brand"><span className={`brand-mark${siteSettings.logo_data ? " has-custom-logo" : ""}${isSiteSettingsLoading ? " site-brand-loading" : ""}`}><SiteBrandIcon logoData={siteSettings.logo_data} isLoading={isSiteSettingsLoading} /></span><span>MENU RESTAURANT SOKONE</span></div>
          </header>
          <div className="restaurant-layout">
            {renderRestaurantNav("expenses")}
            <section className="restaurant-content restaurant-expenses-page-content">
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap", marginBottom: 16 }}>
                <button
                  className="secondary-button history-button"
                  type="button"
                  onClick={() => setExpenseHistoryOpen(true)}
                >
                  <History size={16} /> Historique des dépenses
                </button>
              </div>
              <div className="expense-total-card" style={{ marginBottom: 16 }}><span>Dépenses aujourd’hui</span><strong>{totalExpenses.toLocaleString("fr-FR")} FCFA</strong></div>
              {error && <div className="notice notice-warning" role="alert">{error}</div>}
              <div className="expenses-layout">
                <form className="expense-form-panel" onSubmit={saveExpense}>
                  <h2>Nouvelle dépense</h2>
                  <label>Catégorie<select value={expenseForm.category} onChange={(event) => setExpenseForm((current) => ({ ...current, category: event.target.value }))}><option>Achats</option><option>Salaires</option><option>Loyer</option><option>Électricité</option><option>Transport</option><option>Autre</option></select></label>
                  <label>Montant (FCFA)<input type="number" min="1" step="1" value={expenseForm.amount} onChange={(event) => setExpenseForm((current) => ({ ...current, amount: event.target.value }))} required /></label>
                  <label>Description <span>(facultatif)</span><textarea value={expenseForm.description} onChange={(event) => setExpenseForm((current) => ({ ...current, description: event.target.value }))} rows={3} /></label>
                  <button className="primary-button" type="submit" disabled={isSavingExpense}>{isSavingExpense ? "Enregistrement..." : "Enregistrer la dépense"}</button>
                </form>
                <div className="expenses-list-panel">
                  <h2>Dernières dépenses</h2>
                  {isExpensesLoading ? <LoadingIndicator label="Chargement des dépenses..." /> : recentExpenses.length ? recentExpenses.map((expense) => (
                    <article className="expense-item" key={expense.id}>
                      <div><strong>{expense.category}</strong><span>{new Date(`${expense.expense_date}T12:00:00`).toLocaleDateString("fr-FR")}</span>{expense.description && <small>{expense.description}</small>}</div>
                      <b>{expense.amount.toLocaleString("fr-FR")} FCFA</b>
                    </article>
                  )) : <p className="empty-state">Aucune dépense enregistrée pour le moment.</p>}
                </div>
              </div>
              {expenseHistoryOpen && (
                <div
                  className="orders-history-backdrop"
                  role="presentation"
                  onMouseDown={(event) => {
                    if (event.target === event.currentTarget) {
                      setExpenseHistoryOpen(false);
                      setIsExpensesFilterOpen(false);
                    }
                  }}
                >
                  <div
                    className="orders-history-modal"
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="expense-history-title"
                  >
                    <div className="orders-history-header">
                      <div>
                        <div className="eyebrow">ARCHIVES</div>
                        <h2 id="expense-history-title">Historique des dépenses</h2>
                      </div>
                      <button
                        className="close-button"
                        type="button"
                        onClick={() => {
                          setExpenseHistoryOpen(false);
                          setIsExpensesFilterOpen(false);
                        }}
                        aria-label="Fermer"
                      >
                        <X size={20} />
                      </button>
                    </div>
                    <div className="orders-history-body">
                      <div className="expense-history-filter">
                        <button
                          className="secondary-button"
                          type="button"
                          aria-expanded={isExpensesFilterOpen}
                          onClick={() => setIsExpensesFilterOpen((current) => !current)}
                        >
                          <CalendarDays size={16} />
                          {isExpenseHistoryFilterApplied ? "Modifier le filtre" : "Filtrer par date"}
                        </button>
                        {isExpensesFilterOpen && (
                          <div className="expense-history-filter-panel">
                            <label>
                              <span>Du</span>
                              <input
                                type="date"
                                value={expensesStartDate}
                                max={expensesEndDate}
                                onChange={(event) => setExpensesStartDate(event.target.value)}
                              />
                            </label>
                            <label>
                              <span>Au</span>
                              <input
                                type="date"
                                value={expensesEndDate}
                                min={expensesStartDate}
                                onChange={(event) => setExpensesEndDate(event.target.value)}
                              />
                            </label>
                            <div>
                              <button
                                className="secondary-button"
                                type="button"
                                onClick={() => {
                                  const today = new Date().toISOString().slice(0, 10);
                                  setExpensesStartDate(today);
                                  setExpensesEndDate(today);
                                  setIsExpenseHistoryFilterApplied(true);
                                  setIsExpensesFilterOpen(false);
                                }}
                              >
                                Aujourd’hui
                              </button>
                              <button
                                className="primary-button"
                                type="button"
                                onClick={() => {
                                  setIsExpenseHistoryFilterApplied(true);
                                  setIsExpensesFilterOpen(false);
                                }}
                              >
                                Appliquer
                              </button>
                              <button
                                className="text-button"
                                type="button"
                                onClick={() => {
                                  setIsExpenseHistoryFilterApplied(false);
                                  setIsExpensesFilterOpen(false);
                                }}
                              >
                                Tout afficher
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                      <div className="expense-total-card">
                        <span>Total des dépenses enregistrées</span>
                        <strong>{totalExpenseHistory.toLocaleString("fr-FR")} FCFA</strong>
                      </div>
                      {isExpensesLoading ? (
                        <LoadingIndicator label="Chargement des dépenses..." />
                      ) : historyExpenses.length ? (
                        historyExpenses.map((expense) => (
                          <article className="expense-item" key={expense.id}>
                            <div>
                              <strong>{expense.category}</strong>
                              <span>{new Date(`${expense.expense_date}T12:00:00`).toLocaleDateString("fr-FR")}</span>
                              {expense.description && <small>{expense.description}</small>}
                            </div>
                            <b>{expense.amount.toLocaleString("fr-FR")} FCFA</b>
                          </article>
                        ))
                      ) : (
                        <p className="empty-state">Aucune dépense enregistrée pour cette période.</p>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </section>
          </div>
        </main>
      );
    }
    if (effectiveRestaurantPage === "orders") {
      return (
        <main className="restaurant-space">
          <header className="restaurant-topbar">
            <div className="brand">
              <span className={`brand-mark${siteSettings.logo_data ? " has-custom-logo" : ""}${isSiteSettingsLoading ? " site-brand-loading" : ""}`}><SiteBrandIcon logoData={siteSettings.logo_data} isLoading={isSiteSettingsLoading} /></span>
              <span>MENU RESTAURANT SOKONE</span>
            </div>
          </header>
          <div className="restaurant-layout">
            {renderRestaurantNav("orders")}
            <section className="restaurant-content restaurant-orders-page-content">
              <div className="orders-page-actions" style={{ marginBottom: 16 }}>
                <strong className="orders-count">{activeOrders.length} commande{activeOrders.length > 1 ? "s" : ""}</strong>
                <button className="secondary-button history-button" type="button" onClick={() => setOrderHistoryOpen(true)}>
                  <History size={16} /> Historique des commandes
                </button>
              </div>
              {error && <div className="notice notice-warning" role="alert">{error}</div>}
              <div className="orders-management-page-panel">
                {isOrdersLoading ? (
                  <LoadingIndicator label="Chargement des commandes..." />
                ) : activeOrders.length ? (
                  <div className="restaurant-orders-list">
                    {activeOrders.map((order) => renderOrderCard(order))}
                  </div>
                ) : (
                  <p className="empty-state">Aucune commande reçue pour le moment.</p>
                )}
              </div>
            </section>
            {orderHistoryOpen && (
              <div className="orders-history-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && setOrderHistoryOpen(false)}>
                <div className="orders-history-modal" role="dialog" aria-modal="true" aria-labelledby="order-history-title">
                  <div className="orders-history-header">
                    <div>
                      <div className="eyebrow">ARCHIVES</div>
                      <h2 id="order-history-title">Historique des commandes</h2>
                    </div>
                    <button className="close-button" type="button" onClick={() => setOrderHistoryOpen(false)} aria-label="Fermer">
                      <X size={20} />
                    </button>
                  </div>
                  <div className="orders-history-body">
                    <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 16 }}>
                      {[
                        { key: "all", label: "Tout" },
                        { key: "delivered", label: "Livrée" },
                        { key: "cancelled", label: "Annulée" },
                      ].map((filter) => (
                        <button
                          key={filter.key}
                          type="button"
                          className={orderHistoryStatus === filter.key ? "primary-button" : "secondary-button"}
                          onClick={() => setOrderHistoryStatus(filter.key as typeof orderHistoryStatus)}
                          style={{ padding: "8px 12px", fontSize: 13 }}
                        >
                          {filter.label}
                        </button>
                      ))}
                    </div>
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 12, marginBottom: 16 }}>
                      <label style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: 12, color: "#475569" }}>
                        <span>Du</span>
                        <input
                          type="date"
                          value={orderHistoryStartDate}
                          onChange={(event) => setOrderHistoryStartDate(event.target.value)}
                          style={{ border: "1px solid #fed7aa", borderRadius: 10, padding: "8px 10px", background: "#fff" }}
                        />
                      </label>
                      <label style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: 12, color: "#475569" }}>
                        <span>Au</span>
                        <input
                          type="date"
                          value={orderHistoryEndDate}
                          onChange={(event) => setOrderHistoryEndDate(event.target.value)}
                          style={{ border: "1px solid #fed7aa", borderRadius: 10, padding: "8px 10px", background: "#fff" }}
                        />
                      </label>
                    </div>
                    <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: 12 }}>
                      <button
                        type="button"
                        className="secondary-button"
                        onClick={() => {
                          const start = new Date();
                          start.setDate(start.getDate() - 6);
                          start.setHours(0, 0, 0, 0);
                          const end = new Date();
                          end.setHours(23, 59, 59, 0);
                          setOrderHistoryStatus("all");
                          setOrderHistoryStartDate(start.toISOString().slice(0, 10));
                          setOrderHistoryEndDate(end.toISOString().slice(0, 10));
                        }}
                        style={{ padding: "8px 12px", fontSize: 13 }}
                      >
                        Réinitialiser
                      </button>
                    </div>
                    {filteredArchivedOrders.length ? filteredArchivedOrders.map((order) => renderOrderCard(order, true)) : (
                      <p className="empty-state">Aucune commande dans cette période.</p>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        </main>
      );
    }
    return (
      <main className="restaurant-space">
        <header className="restaurant-topbar">
          <div className="brand">
            <span className={`brand-mark${siteSettings.logo_data ? " has-custom-logo" : ""}${isSiteSettingsLoading ? " site-brand-loading" : ""}`}>
              <SiteBrandIcon logoData={siteSettings.logo_data} isLoading={isSiteSettingsLoading} />
            </span>
            <span>
              MENU RESTAURANT SOKONE
            </span>
          </div>
        </header>
        <div className="restaurant-layout">
          {renderRestaurantNav("menu")}
          <section className="restaurant-content">
            <div style={{ marginBottom: 16, display: "flex", justifyContent: "flex-end" }}>
              <button className="primary-button" onClick={() => openDishForm()}>
                <Plus size={18} /> Ajouter un plat
              </button>
            </div>
            {error && <div className="notice notice-warning" role="alert">{error}</div>}
            <section className="stats-grid restaurant-stats">
              <div className="stat-card">
                <div className="stat-icon stat-icon-purple">
                  <Utensils size={20} />
                </div>
                <div>
                  <span>Nombre de plats</span>
                  <strong>{dishes.length}</strong>
                  <small className="muted-stat">Dans votre catalogue</small>
                </div>
              </div>
              <div className="stat-card">
                <div className="stat-icon stat-icon-amber">
                  <CalendarDays size={20} />
                </div>
                <div>
                  <span>Menu du jour</span>
                  <strong>{todayDishes.length}</strong>
                  <small className="muted-stat">
                    Plats affichés aujourd’hui
                  </small>
                </div>
              </div>
            </section>
            <section className="space-panel" id="my-menu">
              <div className="section-heading">
                <div>
                  <h2>Mon menu</h2>
                  <p>
                    Tous vos plats, qu’ils soient affichés aujourd’hui ou non.
                  </p>
                </div>
                <button
                  className="secondary-button"
                  onClick={() => openDishForm()}
                >
                  <Plus size={17} /> Ajouter un plat
                </button>
              </div>
              <div className="dish-list">
                {isDishesLoading ? (
                  <LoadingIndicator label="Chargement des plats..." />
                ) : dishes.length ? dishes.map((dish) => (
                  <article className="dish-row" key={dish.id}>
                    <div className="dish-image">
                      {dish.photo_url ? (
                        <img src={dish.photo_url} alt={`Photo de ${dish.name}`} loading="lazy" decoding="async" />
                      ) : (
                        <Utensils size={22} />
                      )}
                    </div>
                    <div className="dish-main">
                      <div className="dish-heading">
                        <h3>{dish.name}</h3>
                        <strong>{dish.price.toLocaleString("fr-FR")} FCFA</strong>
                      </div>
                      <p>{dish.description}</p>
                    </div>
                    <div className="row-actions">
                      <button
                        type="button"
                        className={`menu-day-switch${dish.today ? " is-active" : ""}`}
                        role="switch"
                        aria-checked={dish.today}
                        aria-label={`${dish.today ? "Retirer" : "Ajouter"} ${dish.name} du menu du jour`}
                        onClick={() => void toggleToday(dish)}
                      >
                        <span />
                      </button>
                      <div className="dish-icon-actions">
                        <button
                          onClick={() => openDishForm(dish)}
                          aria-label="Modifier"
                        >
                          <Pencil size={17} />
                        </button>
                        <button
                          className="danger-action"
                          onClick={() => deleteDish(dish)}
                          aria-label="Supprimer"
                        >
                          <Trash2 size={17} />
                        </button>
                      </div>
                    </div>
                  </article>
                )) : <p className="empty-state">Aucun plat enregistré dans ce menu.</p>}
              </div>
            </section>
            <section className="space-panel today-menu-panel" id="today-menu">
              <div className="section-heading">
                <div>
                  <h2>Menu du jour</h2>
                  <p>
                    Voici les plats proposés aujourd’hui.
                  </p>
                </div>
                <span className="today-date">
                  <CalendarDays size={15} /> Aujourd’hui
                </span>
              </div>
              <div className="today-preview">
                {isDishesLoading ? (
                  <LoadingIndicator label="Chargement du menu du jour..." />
                ) : todayDishes.length ? (
                  todayDishes.map((dish) => (
                    <div className="today-item" key={dish.id}>
                      <div className="today-dish-image">
                        {dish.photo_url ? (
                          <img src={dish.photo_url} alt={`Photo de ${dish.name}`} loading="lazy" decoding="async" />
                        ) : (
                          <Utensils size={20} />
                        )}
                      </div>
                      <div className="today-dish-main">
                        <div className="dish-heading">
                          <strong>{dish.name}</strong>
                          <b>{dish.price.toLocaleString("fr-FR")} FCFA</b>
                        </div>
                        {dish.description && <span>{dish.description}</span>}
                      </div>
                    </div>
                  ))
                ) : (
                  <p className="empty-state">
                    Aucun plat n’est affiché aujourd’hui.
                  </p>
                )}
              </div>
            </section>
          </section>
        </div>
        {dishModal && (
          <div className="modal-backdrop" role="presentation">
            <div className="modal-card" role="dialog" aria-modal="true">
              <div className="modal-header">
                <div>
                  <div className="eyebrow">MON MENU</div>
                  <h2>
                    {dishModal === "add"
                      ? "Ajouter un plat"
                      : "Modifier un plat"}
                  </h2>
                </div>
                <button
                  className="close-button"
                  onClick={() => setDishModal(null)}
                  aria-label="Fermer"
                >
                  <X size={20} />
                </button>
              </div>
              <form onSubmit={saveDish}>
                <div className="form-grid">
                  <label>
                    Nom du plat *
                    <input
                      required
                      value={dishForm.name}
                      onChange={(event) =>
                        setDishForm({ ...dishForm, name: event.target.value })
                      }
                      placeholder="Ex. Thiéboudienne"
                    />
                  </label>
                  <label>
                    Prix *
                    <input
                      required
                      min="0"
                      type="number"
                      value={dishForm.price}
                      onChange={(event) =>
                        setDishForm({ ...dishForm, price: event.target.value })
                      }
                      placeholder="2500"
                    />
                  </label>
                  <label className="full-label">
                    Description
                    <textarea
                      value={dishForm.description}
                      onChange={(event) =>
                        setDishForm({
                          ...dishForm,
                          description: event.target.value,
                        })
                      }
                      placeholder="Décrivez votre plat"
                    />
                  </label>
                  <label>
                    Photo
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(event) => {
                        const file = event.target.files?.[0];
                        if (!file) return;
                        const reader = new FileReader();
                        reader.onload = () =>
                          setDishForm((current) => ({
                            ...current,
                            photo_url: String(reader.result),
                          }));
                        reader.readAsDataURL(file);
                      }}
                    />
                    {dishForm.photo_url && (
                      <img
                        className="dish-upload-preview"
                        src={dishForm.photo_url}
                        alt="Aperçu du plat"
                        decoding="async"
                      />
                    )}
                  </label>
                </div>
                <div className="modal-actions">
                  <button
                    type="button"
                    className="text-button"
                    onClick={() => setDishModal(null)}
                  >
                    Annuler
                  </button>
                  <button type="submit" className="primary-button" disabled={isSavingDish}>
                    {isSavingDish ? "Enregistrement..." : "Enregistrer le plat"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </main>
    );
  }

  if (showLogin) {
    return (
      <main className="login-page">
        <header className={`home-page-header login-navigation-header flex items-center justify-between${isHomeHeaderCompact ? " is-compact" : ""}`}>
          <button
            type="button"
            className="home-header-brand home-header-logo-button flex items-center gap-3 font-[Manrope] text-[12px] font-extrabold tracking-[0.12em] text-slate-900 sm:text-[13px]"
            onClick={() => {
              window.scrollTo({ top: 0, behavior: "smooth" });
              setShowLogin(false);
              setShowOrders(false);
            }}
            aria-label="Retour à l’accueil"
            title="Retour à l’accueil"
          >
            <span className={`home-brand-logo grid h-9 w-9 place-items-center rounded-xl text-white shadow-sm${isSiteSettingsLoading ? " site-brand-loading" : siteSettings.logo_data ? " has-custom-logo" : " bg-gradient-to-br from-orange-500 to-orange-600"}`}>
              <SiteBrandIcon logoData={siteSettings.logo_data} isLoading={isSiteSettingsLoading} />
            </span>
            <span className="home-header-title">MENU RESTAURANT SOKONE</span>
          </button>
          <HomeHeaderNavigation
            activePage="login"
            onOrders={() => {
              setShowLogin(false);
              setShowOrders(true);
            }}
            onLogin={openLogin}
          />
        </header>
        <div className="login-card">
          <form onSubmit={handleLogin} className="login-form">
            <label>
              <span>Email</span>
              <input
                required
                type="email"
                autoComplete="email"
                value={loginEmail}
                onChange={(event) => setLoginEmail(event.target.value)}
                placeholder="votre@email.com"
              />
            </label>
            <label>
              <span>Mot de passe</span>
              <input
                required
                type="password"
                autoComplete="current-password"
                value={loginPassword}
                onChange={(event) => setLoginPassword(event.target.value)}
                placeholder="Votre mot de passe"
              />
            </label>
            {loginError && (
              <p className="login-error" role="alert">
                {loginError}
              </p>
            )}
            <button type="submit" className="primary-button login-submit">
              <LogIn size={17} /> Se connecter
            </button>
          </form>

          <button className="back-home-button" onClick={() => setShowLogin(false)}>
            Retour à l’accueil
          </button>
        </div>
      </main>
    );
  }

  if (showOrders) {
    const trackedStatusIndex = trackedOrder
      ? orderProgressStatuses.indexOf(
          trackedOrder.status as (typeof orderProgressStatuses)[number],
        )
      : -1;
    return (
      <main className="orders-page">
        <header className={`home-page-header orders-tracking-header flex items-center justify-between${isHomeHeaderCompact ? " is-compact" : ""}`}>
          <button
            type="button"
            className="home-header-brand home-header-logo-button flex items-center gap-3 font-[Manrope] text-[12px] font-extrabold tracking-[0.12em] text-slate-900 sm:text-[13px]"
            onClick={() => {
              window.scrollTo({ top: 0, behavior: "smooth" });
              setShowLogin(false);
              setShowOrders(false);
            }}
            aria-label="Retour à l’accueil"
            title="Retour à l’accueil"
          >
            <span className={`home-brand-logo grid h-9 w-9 place-items-center rounded-xl text-white shadow-sm${isSiteSettingsLoading ? " site-brand-loading" : siteSettings.logo_data ? " has-custom-logo" : " bg-gradient-to-br from-orange-500 to-orange-600"}`}>
              <SiteBrandIcon logoData={siteSettings.logo_data} isLoading={isSiteSettingsLoading} />
            </span>
            <span className="home-header-title">MENU RESTAURANT SOKONE</span>
          </button>
          <HomeHeaderNavigation
            activePage="orders"
            onOrders={() => {
              setShowLogin(false);
              setShowOrders(true);
            }}
            onLogin={openLogin}
          />
        </header>
        <section className="orders-page-content">
          {orderNumber && !trackedOrder && (
            <div className="order-confirmation" role="status">
              <div className="order-confirmation-icon"><Check size={22} /></div>
              <div className="order-confirmation-copy">
                <p>Votre commande est enregistrée sous le numéro <strong>{orderNumber}</strong>.</p>
                <button type="button" onClick={copyOrderNumber} aria-label="Copier le numéro de commande">
                  <Copy size={14} /> {numberCopied ? "Copié" : "Copier"}
                </button>
              </div>
            </div>
          )}
          <div className="order-tracking-panel">
            {!trackedOrder && (
              <>
                <div className="order-tracking-heading">
                  <span className="order-tracking-heading-icon"><ShoppingBag size={21} /></span>
                  <div>
                    <h2>Suivre ma commande</h2>
                  </div>
                </div>
                <form className="tracking-form" onSubmit={trackOrder}>
                  <label>
                    <span>Numéro de commande</span>
                    <input
                      autoComplete="off"
                      value={trackingNumber}
                      onChange={(event) => setTrackingNumber(event.target.value.toUpperCase())}
                      placeholder="SM-2847"
                      required
                    />
                  </label>
                  <label>
                    <span>Téléphone utilisé pour la commande</span>
                    <input
                      type="tel"
                      inputMode="numeric"
                      autoComplete="tel"
                      value={trackingPhone}
                      onChange={(event) => setTrackingPhone(event.target.value.replace(/[^0-9 ]/g, ""))}
                      placeholder="77 123 45 67"
                      pattern="7[0-9](?: ?[0-9]){7}"
                      title="Entrez les 9 chiffres du numéro utilisé lors de la commande"
                      required
                    />
                  </label>
                  <button className="order-submit-button tracking-submit-button" type="submit" disabled={trackingLoading || !supabase}>
                    {trackingLoading ? <><span className="tracking-button-spinner" aria-hidden="true" /> Recherche de votre commande...</> : <><Search size={18} /> Voir ma commande</>}
                  </button>
                </form>
                {!supabase && <p className="order-error" role="alert">Le suivi est momentanément indisponible. Réessayez un peu plus tard.</p>}
                {trackingError && <p className="order-error tracking-error" role="alert">{trackingError}</p>}
              </>
            )}
            {trackedOrder && (
              <div className="tracked-order-result tracked-order-details" aria-live="polite">
                <button
                  className="tracking-new-search-button"
                  type="button"
                  onClick={() => {
                    setTrackedOrder(null);
                    setTrackingError("");
                  }}
                >
                  <Search size={15} /> Suivre une autre commande
                </button>
                {trackedOrder.status === "Annulée" ? (
                  <section className="tracked-order-cancellation">
                    <h2>Commande annulée</h2>
                    <p>
                      La commande que vous avez effectuée a été annulée. Pour plus d’informations,
                      contactez le restaurant <strong>{trackedOrder.restaurantName}</strong>.
                    </p>
                    {trackedOrder.restaurantPhones.length ? (
                      <div className="tracked-order-cancellation-phones" aria-label="Téléphones du restaurant">
                        {trackedOrder.restaurantPhones.map((number, index) => (
                          <a href={`tel:${getTelephoneHref(number)}`} key={`${number}-${index}`}>
                            <Phone size={17} />
                            <span>{number}</span>
                          </a>
                        ))}
                      </div>
                    ) : (
                      <p className="tracked-order-no-phone">
                        Aucun numéro de téléphone n’est renseigné pour ce restaurant.
                      </p>
                    )}
                  </section>
                ) : (
                  <>
                <div className="tracked-order-result-heading">
                  <div>
                    <span>Votre commande</span>
                    <strong>{`SM-${String(trackedOrder.id).padStart(4, "0")}`}</strong>
                  </div>
                  <span className={`tracked-order-status-badge${trackedOrder.status === "Annulée" ? " is-cancelled" : trackedOrder.status === "Livrée" ? " is-delivered" : ""}`}>
                    {trackedOrder.status}
                  </span>
                </div>
                <p className="tracked-order-status-message">
                  {trackingStatusMessages[trackedOrder.status] ?? "Le statut de votre commande sera bientôt mis à jour."}
                </p>
                {trackedOrder.status === "Annulée" ? (
                  <div className="tracked-order-cancelled-help">
                    <CircleHelp size={18} />
                    <span>Pour en savoir plus, contactez directement le restaurant.</span>
                  </div>
                ) : (
                  <ol className="tracked-order-progress" aria-label={`Avancement : ${trackedOrder.status}`}>
                    {orderProgressStatuses.map((status, index) => {
                      const isComplete = trackedStatusIndex >= 0 && index < trackedStatusIndex;
                      const isCurrent = index === trackedStatusIndex;
                      return (
                        <li
                          key={status}
                          className={`${isComplete ? "is-complete" : ""}${isCurrent ? " is-current" : ""}`}
                          aria-current={isCurrent ? "step" : undefined}
                        >
                          <span className="tracked-order-progress-dot">
                            {isComplete ? <Check size={13} /> : index + 1}
                          </span>
                          <span>{status}</span>
                        </li>
                      );
                    })}
                  </ol>
                )}
                <div className="tracked-order-summary">
                  <div><span>Restaurant</span><strong>{trackedOrder.restaurantName}</strong></div>
                  <div><span>Total de la commande</span><strong>{trackedOrder.total_amount.toLocaleString("fr-FR")} FCFA</strong></div>
                  <div><span>Date</span><strong>{new Date(trackedOrder.created_at).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" })}</strong></div>
                </div>
                <section className="tracked-order-items">
                  <h3>Vos plats</h3>
                  {trackedOrder.items.length ? trackedOrder.items.map((item, index) => (
                    <div className="tracked-order-item" key={`${item.name}-${index}`}>
                      <strong>{item.quantity} × {item.name}</strong>
                      <b>{(item.quantity * item.unit_price).toLocaleString("fr-FR")} FCFA</b>
                    </div>
                  )) : <p>Aucun détail disponible pour cette commande.</p>}
                  {trackedOrder.notes && <div className="tracked-order-note"><span>Votre note au restaurant</span><p>{trackedOrder.notes}</p></div>}
                </section>
                  </>
                )}
                {trackedOrder.status === "Livrée" && trackedOrder.rating === null && !ratingSubmitted && (
                  <section className="order-review-panel">
                    <h3>Votre avis</h3>
                    <div className="star-rating" aria-label="Note de la commande">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <button
                          key={star}
                          type="button"
                          className={`star-button ${star <= ratingValue ? "active" : ""}`}
                          onClick={() => {
                            setRatingValue(star);
                            setRatingSubmitted(false);
                          }}
                          aria-label={`Noter ${star} étoile${star > 1 ? "s" : ""}`}
                        >
                          ★
                        </button>
                      ))}
                    </div>
                    <label className="review-field">
                      Commentaire <span>(facultatif)</span>
                      <textarea
                        value={reviewText}
                        onChange={(event) => setReviewText(event.target.value)}
                        rows={3}
                        maxLength={300}
                        placeholder="Décrivez votre expérience..."
                      />
                    </label>
                    <button className="order-submit-button review-submit-button" type="button" onClick={submitOrderRating} disabled={ratingValue === 0 || ratingSubmitted}>
                      {ratingSubmitted ? "Avis envoyé" : "Envoyer l’avis"}
                    </button>
                  </section>
                )}
              </div>
            )}
          </div>
        </section>
      </main>
    );
  }

  if (showHome) {
    const foodIcons = [Beef, Fish, Drumstick, Fish, Drumstick, Beef];
    const foodIllustrationLayout = [
      { left: "-2%", top: "-30%", rotation: -22, size: 3 },
      { left: "4%", top: "48%", rotation: 28, size: 0 },
      { left: "10%", top: "-18%", rotation: 17, size: 2 },
      { left: "14%", top: "62%", rotation: -35, size: 1 },
      { left: "20%", top: "18%", rotation: 8, size: 0 },
      { left: "25%", top: "-38%", rotation: -9, size: 3 },
      { left: "30%", top: "54%", rotation: 24, size: 1 },
      { left: "35%", top: "-12%", rotation: -31, size: 2 },
      { left: "41%", top: "34%", rotation: 14, size: 0 },
      { left: "46%", top: "68%", rotation: -18, size: 1 },
      { left: "51%", top: "-28%", rotation: 34, size: 3 },
      { left: "57%", top: "40%", rotation: -7, size: 2 },
      { left: "62%", top: "72%", rotation: 21, size: 0 },
      { left: "67%", top: "-16%", rotation: -26, size: 1 },
      { left: "72%", top: "30%", rotation: 12, size: 2 },
      { left: "77%", top: "61%", rotation: -33, size: 3 },
      { left: "82%", top: "-33%", rotation: 19, size: 1 },
      { left: "87%", top: "40%", rotation: -13, size: 0 },
      { left: "92%", top: "67%", rotation: 31, size: 2 },
      { left: "96%", top: "-20%", rotation: -28, size: 1 },
      { left: "23%", top: "82%", rotation: 11, size: 2 },
      { left: "44%", top: "80%", rotation: -24, size: 0 },
      { left: "69%", top: "84%", rotation: 26, size: 1 },
      { left: "89%", top: "82%", rotation: -16, size: 2 },
    ] as const;
    return (
      <main className="home-page home-page-loading-transition min-h-screen bg-[#fffaf6] text-slate-800">
        <header className={`home-page-header flex items-center justify-between border-b border-orange-100 bg-white px-6 py-4 sm:px-12${isHomeHeaderCompact ? " is-compact" : ""}`}>
          <div className="home-header-brand flex items-center gap-3 font-[Manrope] text-[12px] font-extrabold tracking-[0.12em] text-slate-900 sm:text-[13px]">
            <span className={`home-brand-logo grid h-9 w-9 place-items-center rounded-xl text-white shadow-sm${isSiteSettingsLoading ? " site-brand-loading" : siteSettings.logo_data ? " has-custom-logo" : " bg-gradient-to-br from-orange-500 to-orange-600"}`}>
              <SiteBrandIcon logoData={siteSettings.logo_data} isLoading={isSiteSettingsLoading} />
            </span>
            <span className="home-header-title">MENU RESTAURANT SOKONE</span>
          </div>
          {isAuthenticated ? (
            <div className="flex items-center gap-2">
              <button
                className="icon-button home-action"
                onClick={handleLogout}
                aria-label="Se déconnecter"
                title="Se déconnecter"
              >
                <LogOut size={19} />
              </button>
              <button
                className="secondary-button"
                onClick={() => setShowHome(false)}
              >
                <LayoutDashboard size={16} /> Espace admin
              </button>
            </div>
          ) : (
            <div className="home-header-compact-actions" aria-label="Actions rapides">
              <button
                type="button"
                className="home-header-compact-button"
                onClick={() => setShowOrders(true)}
                aria-label="Mes commandes"
                title="Mes commandes"
              >
                <ShoppingBag size={18} />
              </button>
              <button
                type="button"
                className="home-header-compact-button"
                onClick={openLogin}
                aria-label="Connexion"
                title="Connexion"
              >
                <UserRound size={18} />
              </button>
            </div>
          )}
        </header>

        <section className="home-page-content mx-auto max-w-6xl w-full px-6 pb-10 pt-4 sm:px-12 sm:pt-6">
          <div className="home-intro-block relative mb-4 overflow-hidden rounded-[26px] border border-orange-200 bg-[radial-gradient(circle_at_top_left,_rgba(239,68,68,0.18),transparent_28%),radial-gradient(circle_at_bottom_right,_rgba(250,204,21,0.18),transparent_22%),linear-gradient(135deg,_#fff1ee_0%,_#fff6eb_30%,_#fff9d7_100%)] p-4 shadow-[0_24px_60px_rgba(15,23,42,0.06)] sm:p-6">
            <div className="home-food-illustrations" aria-hidden="true">
              {foodIllustrationLayout.map((position, index) => {
                const FoodIcon = foodIcons[index % foodIcons.length];
                return (
                  <FoodIcon
                    key={index}
                    className={`home-food-drawing home-food-size-${position.size}`}
                    style={{
                      left: position.left,
                      top: position.top,
                      transform: `rotate(${position.rotation}deg)`,
                    }}
                  />
                );
              })}
            </div>
            <h2 className="relative z-10 max-w-2xl bg-gradient-to-r from-red-500 via-orange-500 to-yellow-500 bg-clip-text font-[Manrope] text-xl font-black leading-tight text-transparent sm:text-[1.8rem]">
              {siteSettings.home_title}
            </h2>
            <p className="relative z-10 mt-2 max-w-2xl text-xs leading-6 text-slate-600 sm:text-sm">
              {siteSettings.home_subtitle}
            </p>
          </div>
          <label className="home-restaurant-search">
            <Search size={18} aria-hidden="true" />
            <input
              type="search"
              value={homeRestaurantSearch}
              onChange={(event) => setHomeRestaurantSearch(event.target.value)}
              placeholder="Rechercher un restaurant..."
              aria-label="Rechercher un restaurant"
              autoComplete="off"
            />
            {homeRestaurantSearch && (
              <button
                type="button"
                onClick={() => setHomeRestaurantSearch("")}
                aria-label="Effacer la recherche"
                title="Effacer la recherche"
              >
                <X size={16} />
              </button>
            )}
          </label>
          <div id="home-restaurants" className="home-restaurant-grid mt-2 grid gap-5 sm:grid-cols-2">
            {isLoading ? (
              <LoadingIndicator label="Chargement des restaurants..." />
            ) : homeVisibleRestaurants.length === 0 ? (
              <p className="home-search-empty">
                {homeRestaurantSearch.trim()
                  ? `Aucun restaurant ne correspond à « ${homeRestaurantSearch.trim()} ».`
                  : "Aucun restaurant disponible pour le moment."}
              </p>
            ) : homeVisibleRestaurants.map((restaurant) => (
                <article
                  key={restaurant.id}
                  className="home-restaurant-card group overflow-hidden rounded-[24px] border border-orange-100 bg-white shadow-[0_14px_30px_rgba(15,23,42,0.05)] transition duration-200 hover:-translate-y-1 hover:shadow-[0_20px_40px_rgba(15,23,42,0.09)]"
                  onClick={() => openPublicMenu(restaurant)}
                  style={{ cursor: restaurant.status === "open" ? "pointer" : "default" }}
                >
                  <div className="restaurant-public-image">
                    {restaurant.photo_url ? (
                      <img
                        src={restaurant.photo_url}
                        alt={`Photo de ${restaurant.name}`}
                        loading="lazy"
                        decoding="async"
                      />
                    ) : (
                      <div className="restaurant-public-placeholder">
                        <Store size={38} />
                      </div>
                    )}
                    <span className={`status-pill status-${restaurant.status}`}>
                      {restaurant.status === "open" ? "Ouvert" : "Fermé"}
                    </span>
                  </div>

                  <div className="home-restaurant-body p-5">
                    <div className="flex items-start justify-between gap-3">
                      <h2 className="font-[Manrope] text-xl font-extrabold text-slate-900">
                        {restaurant.name}
                      </h2>
                    </div>

                    <div className="mt-3 flex items-center gap-2 text-sm text-slate-500">
                      <MapPin size={14} className="text-orange-500" />
                      <span className="home-restaurant-address">{restaurant.address}</span>
                    </div>

                    <div className="home-restaurant-actions mt-5">
                      <a
                        className={`home-restaurant-menu-button inline-flex items-center justify-center gap-1.5 rounded-full px-3 py-2 text-[14px] font-extrabold text-white transition ${
                          restaurant.status === "open" ? "is-open" : "is-closed"
                        }`}
                        href={getRestaurantPublicPath(restaurant)}
                        onClick={(event) => {
                          event.stopPropagation();
                          event.preventDefault();
                          openPublicMenu(restaurant);
                        }}
                        aria-disabled={restaurant.status !== "open"}
                        tabIndex={restaurant.status === "open" ? 0 : -1}
                      >
                        {restaurant.status === "open" ? "Voir le menu" : "Menu fermé"}
                        <ArrowUpRight size={13} />
                      </a>
                      <div className="home-restaurant-like">
                        <button
                          type="button"
                          className={`home-restaurant-like-button${
                            restaurantLikeStats[restaurant.id]?.liked ? " is-liked" : ""
                          }${
                            likeAnimation?.restaurantId === restaurant.id
                              ? " is-animating"
                              : ""
                          }`}
                          onClick={(event) => void toggleRestaurantLike(event, restaurant)}
                          disabled={
                            isRestaurantLikesLoading ||
                            pendingRestaurantLikeIds.includes(restaurant.id)
                          }
                          aria-label={`${
                            restaurantLikeStats[restaurant.id]?.liked
                              ? "Retirer votre J’aime pour"
                              : "Aimer"
                          } ${restaurant.name}`}
                          aria-pressed={restaurantLikeStats[restaurant.id]?.liked ?? false}
                          title={
                            restaurantLikeStats[restaurant.id]?.liked
                              ? "Retirer votre J’aime"
                              : "J’aime ce restaurant"
                          }
                        >
                          <Heart
                            size={18}
                            fill={
                              restaurantLikeStats[restaurant.id]?.liked
                                ? "currentColor"
                                : "none"
                            }
                            aria-hidden="true"
                          />
                          {likeAnimation?.restaurantId === restaurant.id && (
                            <span
                              className="home-restaurant-like-particles"
                              key={likeAnimation.key}
                              aria-hidden="true"
                            >
                              {Array.from({ length: 6 }, (_, index) => (
                                <Heart
                                  key={index}
                                  className={`home-restaurant-like-particle particle-${index + 1}`}
                                  size={10}
                                  fill="currentColor"
                                />
                              ))}
                            </span>
                          )}
                        </button>
                        <span
                          className="home-restaurant-like-count"
                          aria-label={`${restaurantLikeStats[restaurant.id]?.count ?? 0} J’aime`}
                        >
                          {formatLikeCount(restaurantLikeStats[restaurant.id]?.count ?? 0)}
                        </span>
                      </div>
                    </div>
                  </div>
                </article>
              ))}
          </div>
          {restaurantLikeError && (
            <p className="home-like-error" role="alert">
              {restaurantLikeError}
            </p>
          )}
        </section>
        <footer className="home-footer">
          <p>
            © {new Date().getFullYear()} Menu Restaurant Sokone. Tous droits réservés.
          </p>
          <p className="home-footer-credit">Développé par <strong>Lamine Fall</strong></p>
          <div className="home-footer-contact">
            <span>Me contacter :</span>
            <a href="tel:+221783819349" aria-label="Appeler Lamine Fall">
              <Phone size={15} aria-hidden="true" />
              <span>Appeler</span>
            </a>
            <a
              href="https://wa.me/221783819349"
              target="_blank"
              rel="noreferrer"
              aria-label="Contacter Lamine Fall sur WhatsApp"
            >
              <MessageCircle size={15} aria-hidden="true" />
              <span>WhatsApp</span>
            </a>
          </div>
        </footer>
        {modal === "details" && selected && (
          <div
            className="modal-backdrop"
            role="presentation"
            onMouseDown={(event) =>
              event.target === event.currentTarget && setModal(null)
            }
          >
            <div className="modal-card public-menu-modal" role="dialog" aria-modal="true">
              <div className="details-body">
                <div className="public-restaurant-header">
                  <div className="public-restaurant-header-content">
                    <div className="eyebrow">RESTAURANT</div>
                    <h2>{selected.name}</h2>
                    <div className="public-menu-like-row">
                      <button
                        type="button"
                        className={`home-restaurant-like-button${
                          restaurantLikeStats[selected.id]?.liked ? " is-liked" : ""
                        }${
                          likeAnimation?.restaurantId === selected.id
                            ? " is-animating"
                            : ""
                        }`}
                        onClick={(event) => void toggleRestaurantLike(event, selected)}
                        disabled={
                          isRestaurantLikesLoading ||
                          pendingRestaurantLikeIds.includes(selected.id)
                        }
                        aria-label={`${
                          restaurantLikeStats[selected.id]?.liked
                            ? "Retirer votre J’aime pour"
                            : "Aimer"
                        } ${selected.name}`}
                        aria-pressed={restaurantLikeStats[selected.id]?.liked ?? false}
                        title={
                          restaurantLikeStats[selected.id]?.liked
                            ? "Retirer votre J’aime"
                            : "J’aime ce restaurant"
                        }
                      >
                        <Heart
                          size={18}
                          fill={
                            restaurantLikeStats[selected.id]?.liked
                              ? "currentColor"
                              : "none"
                          }
                          aria-hidden="true"
                        />
                        {likeAnimation?.restaurantId === selected.id && (
                          <span
                            className="home-restaurant-like-particles"
                            key={likeAnimation.key}
                            aria-hidden="true"
                          >
                            {Array.from({ length: 6 }, (_, index) => (
                              <Heart
                                key={index}
                                className={`home-restaurant-like-particle particle-${index + 1}`}
                                size={10}
                                fill="currentColor"
                              />
                            ))}
                          </span>
                        )}
                      </button>
                      <span
                        className="home-restaurant-like-count"
                        aria-label={`${restaurantLikeStats[selected.id]?.count ?? 0} J’aime`}
                      >
                        {formatLikeCount(restaurantLikeStats[selected.id]?.count ?? 0)}
                      </span>
                    </div>
                  </div>
                  <button
                    className="close-button"
                    onClick={() => setModal(null)}
                    aria-label="Fermer"
                  >
                    <X size={20} />
                  </button>
                </div>

                <div className="public-restaurant-hero">
                  {selected.photo_url && (
                    <img
                      className="details-photo"
                      src={selected.photo_url}
                      alt={`Photo de ${selected.name}`}
                      decoding="async"
                    />
                  )}
                  <div className="public-restaurant-summary">
                    <div className="restaurant-address-inline">
                      <MapPin size={15} />
                      <span>{selected.address}</span>
                      <a
                        className="directions-link"
                        href={getRestaurantMapUrl(selected.position, selected.address)}
                        target="_blank"
                        rel="noreferrer"
                      >
                        Itinéraire <ArrowUpRight size={14} />
                      </a>
                    </div>
                  </div>
                </div>
                {selected.subscription_plan === "visibility" || !selected.subscription_plan ? (
                  <div className="public-order-unavailable" role="status">
                    <div>
                      <p>La commande en ligne n’est pas encore activée pour ce restaurant. Contacte directement le restaurant pour passer ta commande.</p>
                    </div>
                    <div className="public-order-contact-list">
                      {parsePhoneEntries(selected.phone).length ? parsePhoneEntries(selected.phone).map((phone, index) => (
                        <a href={`tel:${phone.number.replace(/\s/g, "")}`} key={`${phone.number}-${index}`}>
                          <Phone size={14} /> {phone.number} <span>({formatPhoneOperatorLabel(phone.operator)})</span>
                        </a>
                      )) : <span className="public-order-no-contact">Numéro de téléphone non renseigné.</span>}
                    </div>
                  </div>
                ) : null}
                <div id="public-restaurant-menu" className="public-menu">
                  <h3>Menu du restaurant</h3>
                  {isPublicMenuLoading ? (
                    <div className="loading-indicator menu-loading-indicator">
                      <span className="loading-spinner" aria-hidden="true" />
                      <span className="restaurant-loading-message menu-loading-message" aria-hidden="true">
                        {typedMenuLoadingMessage}
                        <span className="restaurant-loading-caret" aria-hidden="true" />
                      </span>
                      <span className="sr-only" role="status" aria-live="polite" aria-atomic="true">
                        {menuLoadingMessages[menuLoadingMessageIndex]}
                      </span>
                    </div>
                  ) : publicMenuDishes.length ? (
                    publicMenuDishes.map((dish) => (
                      <div className={`public-menu-item ${dish.available ? "" : "public-menu-item-unavailable"}`} key={dish.id}>
                        <div className="public-menu-image">
                          {dish.photo_url ? (
                            <img
                              src={dish.photo_url}
                              alt={`Photo de ${dish.name}`}
                              loading="lazy"
                              decoding="async"
                            />
                          ) : (
                            <Utensils size={18} />
                          )}
                        </div>
                        <div>
                          <strong>{dish.name}</strong>
                          <span>{dish.description}</span>
                        </div>
                        <div className="public-menu-item-action">
                          <b>{dish.price.toLocaleString("fr-FR")} FCFA</b>
                          {selected.subscription_plan !== "visibility" && selected.subscription_plan ? (
                            <button
                              className="add-to-cart-button"
                              type="button"
                              onClick={() => addToCart(dish)}
                              disabled={!dish.available}
                            >
                              {dish.available ? <><Plus size={14} /> Ajouter</> : "En rupture"}
                            </button>
                          ) : null}
                        </div>
                      </div>
                    ))
                  ) : (
                    <p className="empty-state">
                      Les plats sont en réunion avec le cuisinier. Repasse un peu plus tard !
                    </p>
                  )}
                </div>
                {cartItems.length > 0 && selected.subscription_plan !== "visibility" && selected.subscription_plan && (
                  <form ref={orderPanelRef} className="order-panel" onSubmit={submitOrder}>
                    <div className="order-panel-heading">
                      <div className="order-panel-title-wrap">
                        <ShoppingBag size={17} />
                        <h3>Commande</h3>
                      </div>
                      <div className="order-total-badge">
                        {(cartItems
                          .reduce((total, item) => total + item.price * item.quantity, 0)
                          + (isDeliverySelected ? 500 : 0)).toLocaleString("fr-FR")} FCFA
                      </div>
                    </div>

                    <div className="order-form-layout">
                      <div className="order-section-card order-section-compact order-cart-section">
                        <div className="order-items">
                          {cartItems.map((item) => (
                            <div className="order-item" key={item.id}>
                              <div className="order-item-name-wrap">
                                <span className="order-item-name">{item.name}</span>
                              </div>
                              <div className="quantity-controls">
                                <button type="button" onClick={() => updateCartQuantity(item.id, -1)} aria-label={`Retirer un ${item.name}`}>
                                  <Minus size={13} />
                                </button>
                                <strong>{item.quantity}</strong>
                                <button type="button" onClick={() => updateCartQuantity(item.id, 1)} aria-label={`Ajouter un ${item.name}`}>
                                  <Plus size={13} />
                                </button>
                              </div>
                              <strong className="order-item-subtotal">
                                {(item.price * item.quantity).toLocaleString("fr-FR")} FCFA
                              </strong>
                            </div>
                          ))}
                        </div>
                      </div>

                      <div className="order-section-card order-section-compact">
                        <div className="order-form-grid">
                          <label>
                            Nom
                            <input autoComplete="name" placeholder="Ex. Awa Ndiaye" value={customerName} onChange={(event) => setCustomerName(event.target.value)} required />
                          </label>
                          <label>
                            Téléphone
                            <input type="tel" inputMode="numeric" autoComplete="tel" placeholder="7X XXX XX XX" pattern="7[0-9](?: ?[0-9]){7}" title="Entrez un numéro de 9 chiffres commençant par 7" value={customerPhone} onChange={(event) => setCustomerPhone(event.target.value.replace(/[^0-9 ]/g, ""))} required />
                          </label>
                          <label className={`delivery-option ${isDeliverySelected ? "delivery-option-active" : ""}`}>
                            <span className="delivery-option-icon"><Truck size={18} /></span>
                            <span className="delivery-option-copy">
                              <strong>Livraison</strong>
                            </span>
                            <strong className="delivery-option-price">+500 FCFA</strong>
                            <input
                              className="delivery-toggle"
                              type="checkbox"
                              checked={isDeliverySelected}
                              onChange={(event) => setIsDeliverySelected(event.target.checked)}
                              aria-label="Ajouter la livraison au total, 500 FCFA"
                            />
                          </label>
                          {isDeliverySelected && (
                            <label className="order-address-field">
                              Adresse de livraison
                              <input autoComplete="street-address" placeholder="Quartier, rue, repère" value={deliveryAddress} onChange={(event) => setDeliveryAddress(event.target.value)} required />
                            </label>
                          )}
                          <label className="order-address-field">
                            Note
                            <textarea value={orderNotes} onChange={(event) => setOrderNotes(event.target.value)} maxLength={300} rows={3} placeholder="Ex. sans oignons, appelez à l’arrivée…" />
                          </label>
                        </div>
                      </div>
                    </div>

                    <div className="order-payment-instructions">
                      <div className="order-payment-heading">
                        <span className="order-payment-icon"><WalletCards size={17} /></span>
                        <strong>Paiement mobile</strong>
                      </div>
                      <p>
                        Transférez le total à l’un des numéros :
                      </p>
                      <div className="payment-contact-block">
                        {parsePhoneEntries(selected.phone).length ? (
                          parsePhoneEntries(selected.phone).map((phone, index) => (
                            <div className="payment-contact-item" key={`${phone.number}-${index}`}>
                              <span>{formatPhoneOperatorLabel(phone.operator)}</span>
                              <strong>{phone.number}</strong>
                            </div>
                          ))
                        ) : (
                          <span className="public-order-no-contact">
                            Numéro de paiement indisponible
                          </span>
                        )}
                      </div>
                    </div>

                    {orderError && <p className="order-error" role="alert">{orderError}</p>}
                    {orderSuccess && <p className="order-success" role="status">{orderSuccess}</p>}
                    <button className="order-submit-button" type="submit" disabled={isOrderSubmitting || !supabase}>
                      {!isOrderSubmitting && <Check size={17} />}
                      {isOrderSubmitting ? "Envoi..." : "Envoyer la commande"}
                    </button>
                  </form>
                )}
              </div>
              <HomeBottomNav
                onOrders={() => setShowOrders(true)}
                onLogin={openLogin}
              />
            </div>
          </div>
        )}
        {modal !== "details" && (
          <HomeBottomNav
            onOrders={() => setShowOrders(true)}
            onLogin={openLogin}
            isHidden={isHomeBottomNavHidden}
          />
        )}
      </main>
    );
  }

  const renderStars = (value: number) =>
    Array.from({ length: 5 }, (_, index) => (
      <span key={index} className={index < Math.round(value) ? "star filled" : "star"}>
        ★
      </span>
    ));

  const orderSummaries = restaurants.map((restaurant) => {
    const restaurantOrders = adminOrders.filter(
      (order) => order.restaurant_id === restaurant.id,
    );

    return {
      id: restaurant.id,
      restaurant: restaurant.name,
      received: restaurantOrders.length,
      delivered: restaurantOrders.filter((order) => order.status === "Livrée").length,
      cancelled: restaurantOrders.filter((order) => order.status === "Annulée").length,
    };
  });

  const reviewSummaries = restaurants.map((restaurant) => {
    const reviews = adminOrders.filter(
      (order) => order.restaurant_id === restaurant.id && order.rating !== null,
    );
    const average = reviews.length
      ? Number(
          (reviews.reduce((sum, review) => sum + (review.rating ?? 0), 0) / reviews.length).toFixed(1),
        )
      : null;

    return {
      id: restaurant.id,
      restaurant: restaurant.name,
      average,
      reviews: reviews.map((review) => ({
        customer: review.customer_name,
        rating: review.rating ?? 0,
        comment: review.review || "Aucun commentaire laissé.",
      })),
    };
  });

  const totalCommands = orderSummaries.reduce(
    (sum, item) => sum + item.received,
    0,
  );
  const totalDelivered = orderSummaries.reduce(
    (sum, item) => sum + item.delivered,
    0,
  );
  const totalCancelled = orderSummaries.reduce(
    (sum, item) => sum + item.cancelled,
    0,
  );
  const ratedRestaurants = reviewSummaries.filter((item) => item.average !== null);
  const avgRestaurantRating = ratedRestaurants.length
    ? (
        ratedRestaurants.reduce((sum, item) => sum + (item.average ?? 0), 0) /
        ratedRestaurants.length
      ).toFixed(1)
    : "0.0";

  const selectedReviewRestaurant =
    reviewSummaries.find((restaurant) => restaurant.id === reviewModalRestaurantId) ??
    null;

  const updateSubscriptionPlan = async (restaurantId: number, plan: SubscriptionPlan) => {
    if (!subscriptionPlanSupported) {
      setError(
        "La colonne subscription_plan manque dans la base Supabase. Ajoutez-la avec la migration SQL pour activer les abonnements.",
      );
      setRestaurants((current) =>
        current.map((restaurant) =>
          restaurant.id === restaurantId
            ? { ...restaurant, subscription_plan: plan }
            : restaurant,
        ),
      );
      return;
    }

    if (supabase) {
      const { error: subscriptionError } = await supabase
        .from("restaurants")
        .update({ subscription_plan: plan })
        .eq("id", restaurantId);
      if (subscriptionError) {
        setError(`Abonnement impossible à modifier : ${subscriptionError.message}`);
        return;
      }
    }

    setRestaurants((current) =>
      current.map((restaurant) =>
        restaurant.id === restaurantId
          ? { ...restaurant, subscription_plan: plan }
          : restaurant,
      ),
    );
    setError(null);
  };

  const toggleAdminMenuDish = async (dish: AdminMenuDish) => {
    const shouldBeInTodayMenu = !dish.today;
    const menuDate = new Date().toISOString().slice(0, 10);
    setUpdatingAdminDishIds((current) => [...current, dish.id]);

    try {
      if (supabase) {
        if (shouldBeInTodayMenu) {
          const { error: insertError } = await supabase
            .from("restaurant_menu_days")
            .upsert(
              {
                restaurant_id: dish.restaurantId,
                menu_item_id: dish.id,
                menu_date: menuDate,
              },
              { onConflict: "restaurant_id,menu_item_id,menu_date" },
            );
          if (insertError) throw insertError;
        } else {
          const { error: deleteError } = await supabase
            .from("restaurant_menu_days")
            .delete()
            .eq("restaurant_id", dish.restaurantId)
            .eq("menu_item_id", dish.id)
            .eq("menu_date", menuDate);
          if (deleteError) throw deleteError;
        }
      }

      setAdminMenuDishes((current) =>
        current.map((item) =>
          item.id === dish.id ? { ...item, today: shouldBeInTodayMenu } : item,
        ),
      );
      setAdminMenuError("");
    } catch (toggleError) {
      setAdminMenuError(
        `Impossible de modifier le menu du jour : ${
          toggleError instanceof Error ? toggleError.message : "erreur inconnue"
        }`,
      );
    } finally {
      setUpdatingAdminDishIds((current) =>
        current.filter((dishId) => dishId !== dish.id),
      );
    }
  };

  const renderAdminPage = () => {
    const totalReviewCount = reviewSummaries.reduce(
      (total, restaurant) => total + restaurant.reviews.length,
      0,
    );
    const totalRestaurantLikes = restaurants.reduce(
      (total, restaurant) => total + (restaurantLikeStats[restaurant.id]?.count ?? 0),
      0,
    );
    const dashboardMetrics = [
      {
        label: "Restaurants",
        value: restaurants.length,
        detail: "+12% ce mois",
        tone: "purple",
        icon: <Store size={18} />,
      },
      {
        label: "Commandes reçues",
        value: totalCommands,
        detail: `${totalDelivered} livrées`,
        tone: "green",
        icon: <ShoppingBag size={18} />,
      },
      {
        label: "Commandes annulées",
        value: totalCancelled,
        detail: "Suivi rapide",
        tone: "orange",
        icon: <ClipboardList size={18} />,
      },
      {
        label: "Moyenne avis",
        value: avgRestaurantRating,
        detail: "sur 5 étoiles",
        tone: "blue",
        icon: <BarChart3 size={18} />,
      },
      {
        label: "Nombre total d’avis",
        value: totalReviewCount,
        detail: "avis reçus par les restaurants",
        tone: "purple",
        icon: <ClipboardList size={18} />,
      },
      {
        label: "Nombre total de J’aime",
        value: isRestaurantLikesLoading || restaurantLikeError
          ? "—"
          : totalRestaurantLikes.toLocaleString("fr-FR"),
        detail: restaurantLikeError
          ? "Compteur indisponible"
          : "J’aime cumulés sur tous les restaurants",
        tone: "orange",
        icon: <Heart size={18} fill="currentColor" />,
      },
      {
        label: "Restaurants ouverts",
        value: restaurants.filter((restaurant) => restaurant.status === "open" && !restaurant.is_suspended).length,
        detail: "ouverts et non suspendus",
        tone: "green",
        icon: <Activity size={18} />,
      },
      {
        label: "Restaurants fermés",
        value: restaurants.filter((restaurant) => restaurant.status === "closed" && !restaurant.is_suspended).length,
        detail: "fermés par le restaurant",
        tone: "blue",
        icon: <Store size={18} />,
      },
      {
        label: "Restaurants suspendus",
        value: restaurants.filter((restaurant) => restaurant.is_suspended).length,
        detail: "suspendus par l’administration",
        tone: "orange",
        icon: <Store size={18} />,
      },
      {
        label: "Nombre total de plats",
        value: adminMenuStats.total,
        detail: "tous les restaurants",
        tone: "purple",
        icon: <Utensils size={18} />,
      },
      {
        label: "Plats du jour",
        value: adminMenuStats.today,
        detail: "dans les menus du jour",
        tone: "orange",
        icon: <CalendarDays size={18} />,
      },
    ];

    const renderDashboard = () => (
      <div className="admin-page">
        <div className="admin-summary-grid">
          {dashboardMetrics.map((metric) => (
            <div key={metric.label} className="summary-card">
              <div className={`summary-icon ${metric.tone}`}>{metric.icon}</div>
              <div>
                <p>{metric.label}</p>
                <strong>{metric.value}</strong>
                <span>{metric.detail}</span>
              </div>
            </div>
          ))}
        </div>

      </div>
    );

    const renderRestaurants = () => (
      <div className="admin-page">
        <div className="admin-page-header">
          <button className="primary-button" onClick={openAdd}>
            <Plus size={16} /> Nouveau restaurant
          </button>
        </div>

        <div className="admin-table-wrap admin-restaurants-table-wrap">
          <table className="admin-table admin-restaurants-table">
            <thead>
              <tr>
                <th>Restaurant</th>
                <th>Contact</th>
                <th>Adresse</th>
                <th>Statut</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {restaurants.map((restaurant) => (
                <tr key={restaurant.id}>
                  <td data-label="Restaurant">
                    <div className="restaurant-name-cell">
                      <div className="restaurant-logo">{restaurant.name.slice(0, 1)}</div>
                      <div>
                        <strong>{restaurant.name}</strong>
                        <small>{restaurant.email}</small>
                      </div>
                    </div>
                  </td>
                  <td data-label="Contact">
                    <span>{restaurant.phone}</span>
                  </td>
                  <td data-label="Adresse">
                    <span>{restaurant.address}</span>
                  </td>
                  <td data-label="Statut">
                    <span className={`status-pill status-${restaurant.is_suspended ? "suspended" : restaurant.status}`}>
                      {restaurant.is_suspended
                        ? "Suspendu"
                        : restaurant.status === "open"
                          ? "Ouvert"
                          : "Fermé"}
                    </span>
                  </td>
                  <td data-label="Actions">
                    <div className="admin-actions">
                      <button
                        type="button"
                        className="icon-action-button admin-action-edit"
                        aria-label={`Modifier ${restaurant.name}`}
                        onClick={() => openEdit(restaurant)}
                        title="Modifier"
                      >
                        <Pencil size={16} />
                      </button>
                      <button
                        type="button"
                        className="icon-action-button danger admin-action-suspend"
                        aria-label={restaurant.is_suspended ? `Réactiver ${restaurant.name}` : `Suspendre ${restaurant.name}`}
                        onClick={() => void handleSuspendRestaurant(restaurant.id)}
                        title={restaurant.is_suspended ? "Réactiver" : "Suspendre"}
                      >
                        {restaurant.is_suspended ? <Check size={16} /> : <X size={16} />}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );

    const renderMenus = () => {
      const activeRestaurants = restaurants.filter(
        (restaurant) => !restaurant.is_suspended,
      );

      return (
        <div className="admin-page">
          <div className="admin-page-header">
            <div>
              <span className="eyebrow">GESTION DES MENUS</span>
              <h1>Plats des restaurants</h1>
              <p>Activez ou retirez un plat du menu du jour de son restaurant.</p>
            </div>
          </div>

          {adminMenuError && (
            <div className="notice notice-warning" role="alert">
              {adminMenuError}
            </div>
          )}
          {isAdminMenuLoading && (
            <div className="notice" role="status">Chargement des plats...</div>
          )}
          {!isAdminMenuLoading && !adminMenuError && !activeRestaurants.length && (
            <div className="empty-state">Aucun restaurant non suspendu.</div>
          )}

          <div className="admin-menu-restaurant-list">
            {activeRestaurants.map((restaurant) => {
              const restaurantDishes = adminMenuDishes.filter(
                (dish) => dish.restaurantId === restaurant.id,
              );

              return (
                <section
                  className="admin-menu-restaurant"
                  key={restaurant.id}
                  aria-labelledby={`admin-menu-restaurant-${restaurant.id}`}
                >
                  <div className="admin-menu-restaurant-heading">
                    <div className="restaurant-logo">
                      {restaurant.name.slice(0, 1)}
                    </div>
                    <div className="admin-menu-restaurant-info">
                      <h2 id={`admin-menu-restaurant-${restaurant.id}`}>
                        {restaurant.name}
                      </h2>
                      <span>
                        {restaurantDishes.length} plat{restaurantDishes.length === 1 ? "" : "s"}
                      </span>
                    </div>
                    <span className={`status-pill status-${restaurant.status}`}>
                      {restaurant.status === "open" ? "Ouvert" : "Fermé"}
                    </span>
                  </div>

                  {restaurantDishes.length ? (
                    <div className="admin-menu-dish-list">
                      {restaurantDishes.map((dish) => {
                        const isUpdating = updatingAdminDishIds.includes(dish.id);

                        return (
                          <article className="admin-menu-dish" key={dish.id}>
                            <div className="admin-menu-dish-info">
                              <strong>{dish.name}</strong>
                              {dish.description && <p>{dish.description}</p>}
                              <span>{dish.price.toLocaleString("fr-FR")} FCFA</span>
                            </div>
                            <div className="admin-menu-dish-toggle">
                              <span>
                                {dish.today ? "Au menu aujourd’hui" : "Pas au menu du jour"}
                              </span>
                              <button
                                type="button"
                                className={`menu-day-switch${dish.today ? " is-active" : ""}`}
                                role="switch"
                                aria-checked={dish.today}
                                aria-label={`${dish.today ? "Retirer" : "Ajouter"} ${dish.name} du menu du jour de ${restaurant.name}`}
                                disabled={isUpdating}
                                onClick={() => void toggleAdminMenuDish(dish)}
                              >
                                <span />
                              </button>
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="admin-menu-empty">Aucun plat enregistré pour ce restaurant.</p>
                  )}
                </section>
              );
            })}
          </div>
        </div>
      );
    };

    const renderOrders = () => (
      <div className="admin-page">
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Restaurant</th>
                <th>Reçues</th>
                <th>Livrées</th>
                <th>Annulées</th>
              </tr>
            </thead>
            <tbody>
              {orderSummaries.map((item) => (
                <tr key={item.id}>
                  <td><strong>{item.restaurant}</strong></td>
                  <td>{item.received}</td>
                  <td>{item.delivered}</td>
                  <td>{item.cancelled}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );

    const renderReviews = () => (
      <div className="admin-page">
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Restaurant</th>
                <th>Moyenne</th>
                <th>Étoiles</th>
                <th>J’aime</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {reviewSummaries.map((item) => (
                <tr key={item.id}>
                  <td><strong>{item.restaurant}</strong></td>
                  <td>{item.average === null ? "Aucun avis" : `${item.average}/5`}</td>
                  <td className="stars-cell">{renderStars(item.average ?? 0)}</td>
                  <td>
                    <span className="admin-review-likes">
                      <Heart size={14} fill="currentColor" aria-hidden="true" />
                      {isRestaurantLikesLoading
                        ? "…"
                        : restaurantLikeError
                          ? "—"
                          : (restaurantLikeStats[item.id]?.count ?? 0).toLocaleString("fr-FR")}
                    </span>
                  </td>
                  <td>
                    <button
                      className="secondary-button small-button"
                      onClick={() => setReviewModalRestaurantId(item.id)}
                    >
                      <Eye size={14} /> Détails
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {selectedReviewRestaurant && (
          <div
            className="admin-review-modal-backdrop"
            onClick={() => setReviewModalRestaurantId(null)}
            role="presentation"
          >
            <div className="admin-review-modal" onClick={(event) => event.stopPropagation()}>
              <div className="panel-head">
                <h3>{selectedReviewRestaurant.restaurant}</h3>
                <button className="close-button" onClick={() => setReviewModalRestaurantId(null)}>
                  <X size={18} />
                </button>
              </div>

              <div className="review-average">
                <strong>{selectedReviewRestaurant.average ?? "-"}</strong>
                <span>/5</span>
              </div>

              <div className="review-list">
                {selectedReviewRestaurant.reviews.map((review) => (
                  <div key={`${selectedReviewRestaurant.id}-${review.customer}`} className="review-card">
                    <div className="review-card-head">
                      <strong>{review.customer}</strong>
                      <div className="stars-row">{renderStars(review.rating)}</div>
                    </div>
                    <p>{review.comment}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    );

    const renderSubscriptions = () => {
      const subscriptionSummary = subscriptionPlans.map((plan) => {
        const planRestaurants = restaurants.filter(
          (restaurant) => (restaurant.subscription_plan ?? "visibility") === plan.id,
        );

        return {
          ...plan,
          planRestaurants,
        };
      });

      return (
        <div className="admin-page subscription-page-only">
          <div className="subscription-columns">
            {subscriptionSummary.map((plan) => (
              <section className={`subscription-column subscription-column-${plan.color}`} key={plan.id}>
                <div className="subscription-column-header">
                  <div>
                    <span className="subscription-badge">{plan.name}</span>
                    <h2>{plan.price.toLocaleString("fr-FR")} FCFA</h2>
                  </div>
                  <strong>{plan.planRestaurants.length}</strong>
                </div>

                <div className="subscription-card-body">
                  <div className="subscription-restaurant-list">
                    {plan.planRestaurants.length ? (
                      plan.planRestaurants.map((restaurant) => {
                        const currentIndex = subscriptionPlans.findIndex(
                          (option) => option.id === (restaurant.subscription_plan ?? "visibility"),
                        );
                        const currentPlanIndex = currentIndex >= 0 ? currentIndex : 0;

                        const moveToPlan = (direction: -1 | 1) => {
                          const nextIndex = Math.min(
                            Math.max(currentPlanIndex + direction, 0),
                            subscriptionPlans.length - 1,
                          );
                          const targetPlan = subscriptionPlans[nextIndex];
                          void updateSubscriptionPlan(restaurant.id, targetPlan.id);
                        };

                        return (
                          <div className="subscription-restaurant" key={restaurant.id}>
                            <div className="subscription-restaurant-info">
                              <strong>{restaurant.name}</strong>
                              <span>{restaurant.address}</span>
                            </div>

                            <div className="subscription-restaurant-actions">
                              {currentPlanIndex > 0 && (
                                <button
                                  type="button"
                                  className="mini-plan-button secondary-button"
                                  onClick={() => moveToPlan(-1)}
                                >
                                  Précédent
                                </button>
                              )}
                              {currentPlanIndex < subscriptionPlans.length - 1 && (
                                <button
                                  type="button"
                                  className="mini-plan-button primary-button"
                                  onClick={() => moveToPlan(1)}
                                >
                                  Suivant
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })
                    ) : (
                      <p className="subscription-empty">Aucun restaurant</p>
                    )}
                  </div>
                </div>
              </section>
            ))}
          </div>
        </div>
      );
    };

    const renderViews = () => {
      const palette = [
        "#38c7ff",
        "#20c997",
        "#ff9f43",
        "#a78bfa",
        "#fb7185",
        "#facc15",
        "#2dd4bf",
        "#f472b6",
        "#60a5fa",
        "#a3e635",
      ];
      const hourIndexByTimestamp = new Map(
        publicAnalyticsBuckets.map((bucket, index) => [bucket.getTime(), index]),
      );
      const totalValues = Array(publicAnalyticsBuckets.length).fill(0) as number[];
      const pageValues = new Map<PublicAnalyticsPageKey, number[]>(
        (["home", "restaurant_menu", "order_tracking"] as const).map((pageKey) => [
          pageKey,
          Array(publicAnalyticsBuckets.length).fill(0) as number[],
        ]),
      );
      const restaurantValues = new Map<number, number[]>();

      for (const row of publicAnalyticsRows) {
        const hourIndex = hourIndexByTimestamp.get(
          new Date(row.hour_start).getTime(),
        );
        if (hourIndex === undefined) continue;

        const minutes = row.duration_seconds / 60;
        totalValues[hourIndex] += minutes;
        const pageValuesForKey = pageValues.get(row.page_key);
        if (pageValuesForKey) pageValuesForKey[hourIndex] += minutes;
        if (row.page_key === "restaurant_menu" && row.restaurant_id > 0) {
          const values =
            restaurantValues.get(row.restaurant_id) ??
            Array(publicAnalyticsBuckets.length).fill(0) as number[];
          values[hourIndex] += minutes;
          restaurantValues.set(row.restaurant_id, values);
        }
      }

      const pageDefinitions: Array<{
        key: PublicAnalyticsPageKey;
        label: string;
      }> = [
        { key: "home", label: "Accueil public" },
        { key: "restaurant_menu", label: "Menus des restaurants" },
        { key: "order_tracking", label: "Suivi de commande" },
      ];
      const pageSeries = pageDefinitions.map((page, index) => ({
        label: page.label,
        color: palette[index],
        values: pageValues.get(page.key) ?? [],
      }));
      const restaurantSeries: AnalyticsLineSeries[] = restaurants
        .filter((restaurant) => !restaurant.is_suspended)
        .map((restaurant, index) => ({
          label: restaurant.name,
          color: palette[index % palette.length],
          values:
            restaurantValues.get(restaurant.id) ??
            Array(publicAnalyticsBuckets.length).fill(0) as number[],
        }));

      return (
        <div className="admin-page public-analytics-page">
          <div className="admin-page-header">
            <div>
              <span className="eyebrow">FRÉQUENTATION DU SITE</span>
              <h1>Vues publiques</h1>
              <p>Temps actif passé sur les pages publiques, heure par heure sur les dernières 24 heures.</p>
            </div>
          </div>

          {publicAnalyticsError && (
            <div className="notice notice-warning" role="alert">
              {publicAnalyticsError}
            </div>
          )}
          {isPublicAnalyticsLoading && (
            <div className="notice" role="status">Chargement des statistiques...</div>
          )}
          {!isPublicAnalyticsLoading && !publicAnalyticsError && !publicAnalyticsRows.length && (
            <div className="notice" role="status">
              Les courbes commenceront à afficher des données après l’activation du suivi.
            </div>
          )}

          <section className="public-analytics-chart-card public-analytics-chart-wide">
            <div className="public-analytics-chart-heading">
              <div>
                <h2>Temps passé sur toutes les pages publiques</h2>
                <p>Durée active cumulée par heure, en minutes.</p>
              </div>
            </div>
            <AnalyticsLineChart
              buckets={publicAnalyticsBuckets}
              series={[{
                label: "Toutes les pages",
                color: "#38c7ff",
                values: totalValues,
              }]}
              label="Évolution du temps total passé sur les pages publiques pendant les dernières 24 heures"
            />
          </section>

          <div className="public-analytics-page-charts">
            {pageDefinitions.map((page, index) => (
              <section className="public-analytics-chart-card" key={page.key}>
                <div className="public-analytics-chart-heading">
                  <div>
                    <h2>{page.label}</h2>
                    <p>Temps actif cumulé par heure.</p>
                  </div>
                </div>
                <AnalyticsLineChart
                  buckets={publicAnalyticsBuckets}
                  series={[pageSeries[index]]}
                  label={`Évolution du temps passé sur ${page.label} pendant les dernières 24 heures`}
                />
              </section>
            ))}
          </div>

          <section className="public-analytics-chart-card public-analytics-chart-wide">
            <div className="public-analytics-chart-heading">
              <div>
                <h2>Temps passé par restaurant</h2>
                <p>Une ligne par restaurant non suspendu, sur sa page publique.</p>
              </div>
            </div>
            {restaurantSeries.length ? (
              <AnalyticsLineChart
                buckets={publicAnalyticsBuckets}
                series={restaurantSeries}
                label="Comparaison du temps passé sur la page publique de chaque restaurant pendant les dernières 24 heures"
              />
            ) : (
              <p className="public-analytics-empty">Aucun restaurant non suspendu à afficher.</p>
            )}
          </section>
        </div>
      );
    };

    const renderDishStats = () => {
      const dishesByRestaurant = new Map<number, RestaurantTopDishStat[]>();
      for (const dish of adminTopDishes) {
        const restaurantDishes =
          dishesByRestaurant.get(dish.restaurant_id) ?? [];
        restaurantDishes.push(dish);
        dishesByRestaurant.set(dish.restaurant_id, restaurantDishes);
      }

      return (
        <div className="admin-page dish-statistics-page">
          <div className="admin-page-header">
            <div>
              <span className="eyebrow">PERFORMANCE DES MENUS</span>
              <h1>Statistiques des plats</h1>
              <p>Les trois plats les plus commandés par restaurant, selon les quantités cumulées. Chaque commande est comptée dès son envoi, quel que soit son statut.</p>
            </div>
          </div>

          {adminTopDishesError && (
            <div className="notice notice-warning" role="alert">
              {adminTopDishesError}
            </div>
          )}
          {isAdminTopDishesLoading && (
            <div className="notice" role="status">Chargement des statistiques...</div>
          )}

          <div className="dish-statistics-list">
            {restaurants.map((restaurant) => {
              const restaurantDishes =
                dishesByRestaurant.get(restaurant.id) ?? [];
              const status = restaurant.is_suspended
                ? "suspended"
                : restaurant.status;

              return (
                <section
                  className="dish-statistics-card"
                  key={restaurant.id}
                  aria-labelledby={`dish-statistics-${restaurant.id}`}
                >
                  <header className="dish-statistics-card-header">
                    <div className="restaurant-logo">
                      {restaurant.name.slice(0, 1)}
                    </div>
                    <div className="dish-statistics-restaurant-info">
                      <h2 id={`dish-statistics-${restaurant.id}`}>
                        {restaurant.name}
                      </h2>
                      <span className={`status-pill status-${status}`}>
                        {restaurant.is_suspended
                          ? "Suspendu"
                          : restaurant.status === "open"
                            ? "Ouvert"
                            : "Fermé"}
                      </span>
                    </div>
                    <span className="dish-statistics-top-count">
                      {restaurantDishes.length}/3
                    </span>
                  </header>

                  {restaurantDishes.length ? (
                    <ol className="dish-statistics-ranking">
                      {restaurantDishes.map((dish, index) => (
                        <li className="dish-statistics-row" key={dish.dish_id}>
                          <span className="dish-statistics-rank">{index + 1}</span>
                          <div className="dish-statistics-dish-info">
                            <strong>{dish.dish_name}</strong>
                            <span>
                              {dish.quantity_ordered.toLocaleString("fr-FR")} unité{dish.quantity_ordered === 1 ? "" : "s"} commandée{dish.quantity_ordered === 1 ? "" : "s"}
                            </span>
                          </div>
                          <TrendingUp
                            size={17}
                            className="dish-statistics-trend-icon"
                            aria-hidden="true"
                          />
                        </li>
                      ))}
                    </ol>
                  ) : !isAdminTopDishesLoading && !adminTopDishesError ? (
                    <p className="dish-statistics-empty">
                      Aucune commande enregistrée pour ce restaurant.
                    </p>
                  ) : null}
                </section>
              );
            })}
          </div>
        </div>
      );
    };

    const renderQrCodes = () => (
      <div className="admin-page qr-code-page">
        <div className="admin-page-header">
          <div>
            <span className="eyebrow">ACCÈS RAPIDE AUX MENUS</span>
            <h1>QR code des restaurants</h1>
            <p>
              Scannez un code pour ouvrir directement le menu du restaurant.
              Les codes des nouveaux restaurants apparaissent automatiquement.
            </p>
          </div>
          <button
            type="button"
            className="primary-button qr-code-print-button"
            onClick={() => window.print()}
            disabled={!restaurants.length}
          >
            <Printer size={16} /> Imprimer les QR codes
          </button>
        </div>

        {qrPageError && (
          <div className="notice notice-warning" role="alert">
            {qrPageError}
          </div>
        )}

        {restaurants.length ? (
          <div className="qr-code-grid">
            {restaurants.map((restaurant) => {
              const qrUrl = getRestaurantQrUrl(restaurant.id);
              const status = restaurant.is_suspended
                ? "suspended"
                : restaurant.status;
              const fileName =
                restaurant.name
                  .normalize("NFD")
                  .replace(/[\u0300-\u036f]/g, "")
                  .replace(/[^a-zA-Z0-9]+/g, "-")
                  .replace(/^-|-$/g, "")
                  .toLowerCase() || `restaurant-${restaurant.id}`;

              return (
                <article className="qr-code-card" key={restaurant.id}>
                  <header className="qr-code-card-heading">
                    <div className="restaurant-logo">
                      {restaurant.name.slice(0, 1)}
                    </div>
                    <div>
                      <h2>{restaurant.name}</h2>
                      <span className={`status-pill status-${status}`}>
                        {restaurant.is_suspended
                          ? "Suspendu"
                          : restaurant.status === "open"
                            ? "Ouvert"
                            : "Fermé"}
                      </span>
                    </div>
                  </header>
                  <div className="qr-code-image">
                    <QRCodeSVG
                      id={`restaurant-qrcode-${restaurant.id}`}
                      value={qrUrl}
                      size={192}
                      level="H"
                      marginSize={4}
                      title={`QR code du menu de ${restaurant.name}`}
                    />
                  </div>
                  <a
                    className="qr-code-url"
                    href={qrUrl}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {qrUrl}
                  </a>
                  {restaurant.is_suspended && (
                    <p className="qr-code-suspended-note">
                      Le menu est inaccessible tant que le restaurant est suspendu.
                    </p>
                  )}
                  <button
                    type="button"
                    className="secondary-button qr-code-download-button"
                    onClick={() => {
                      const svg = document.getElementById(
                        `restaurant-qrcode-${restaurant.id}`,
                      );
                      if (!(svg instanceof SVGSVGElement)) {
                        setQrPageError(
                          `Impossible de préparer le QR code de ${restaurant.name}.`,
                        );
                        return;
                      }

                      try {
                        const svgCopy = svg.cloneNode(true) as SVGSVGElement;
                        svgCopy.setAttribute("xmlns", "http://www.w3.org/2000/svg");
                        const svgContent = new XMLSerializer().serializeToString(svgCopy);
                        const file = new Blob([svgContent], {
                          type: "image/svg+xml;charset=utf-8",
                        });
                        const downloadUrl = URL.createObjectURL(file);
                        const link = document.createElement("a");
                        link.href = downloadUrl;
                        link.download = `qrcode-${fileName}.svg`;
                        document.body.appendChild(link);
                        link.click();
                        link.remove();
                        window.setTimeout(
                          () => URL.revokeObjectURL(downloadUrl),
                          1000,
                        );
                        setQrPageError("");
                      } catch (downloadError) {
                        setQrPageError(
                          `Impossible de télécharger le QR code de ${restaurant.name} : ${
                            downloadError instanceof Error
                              ? downloadError.message
                              : "erreur inconnue"
                          }`,
                        );
                      }
                    }}
                  >
                    <Download size={15} /> Télécharger le QR code
                  </button>
                </article>
              );
            })}
          </div>
        ) : (
          <p className="empty-state">Aucun restaurant n’a encore été créé.</p>
        )}
      </div>
    );

    if (adminPage === "dashboard") return renderDashboard();
    if (adminPage === "restaurants") return renderRestaurants();
    if (adminPage === "menus") return renderMenus();
    if (adminPage === "dish_stats") return renderDishStats();
    if (adminPage === "qrcode") return renderQrCodes();
    if (adminPage === "views") return renderViews();
    if (adminPage === "orders") return renderOrders();
    if (adminPage === "subscriptions") return renderSubscriptions();
    return renderReviews();
  };

  return (
    <main className="admin-shell">
      <aside
        id="admin-sidebar"
        className={`sidebar ${mobileNav ? "sidebar-open" : ""}`}
      >
        <div className="brand">
          <span className={`brand-mark${siteSettings.logo_data ? " has-custom-logo" : ""}${isSiteSettingsLoading ? " site-brand-loading" : ""}`}>
            <SiteBrandIcon logoData={siteSettings.logo_data} isLoading={isSiteSettingsLoading} />
          </span>
          <span className="admin-brand-name">MENU RESTAURANT SOKONE</span>
        </div>
        <div className="workspace-label">ESPACE ADMIN</div>
        <nav className="sidebar-nav">
          <button
            className={`nav-item ${adminPage === "dashboard" ? "nav-item-active" : ""}`}
            onClick={() => {
              setAdminPage("dashboard");
              setAdminPanel(null);
              setMobileNav(false);
            }}
          >
            <LayoutDashboard size={18} /> Tableau de bord
          </button>
          <button
            className={`nav-item ${adminPage === "restaurants" ? "nav-item-active" : ""}`}
            onClick={() => {
              setAdminPage("restaurants");
              setAdminPanel(null);
              setMobileNav(false);
            }}
          >
            <Store size={18} /> Restaurants
            <span className="nav-count">{restaurants.length}</span>
          </button>
          <button
            className={`nav-item ${adminPage === "menus" ? "nav-item-active" : ""}`}
            onClick={() => {
              setAdminPage("menus");
              setAdminPanel(null);
              setMobileNav(false);
            }}
          >
            <Utensils size={18} /> Menus du jour
          </button>
          <button
            className={`nav-item ${adminPage === "dish_stats" ? "nav-item-active" : ""}`}
            onClick={() => {
              setAdminPage("dish_stats");
              setAdminPanel(null);
              setMobileNav(false);
            }}
          >
            <TrendingUp size={18} /> Statistiques des plats
          </button>
          <button
            className={`nav-item ${adminPage === "qrcode" ? "nav-item-active" : ""}`}
            onClick={() => {
              setQrPageError("");
              setAdminPage("qrcode");
              setAdminPanel(null);
              setMobileNav(false);
            }}
          >
            <QrCode size={18} /> QR code
          </button>
          <button
            className={`nav-item ${adminPage === "orders" ? "nav-item-active" : ""}`}
            onClick={() => {
              setAdminPage("orders");
              setAdminPanel(null);
              setMobileNav(false);
            }}
          >
            <ShoppingBag size={18} /> Commandes
          </button>
          <button
            className={`nav-item ${adminPage === "reviews" ? "nav-item-active" : ""}`}
            onClick={() => {
              setAdminPage("reviews");
              setAdminPanel(null);
              setMobileNav(false);
            }}
          >
            <ClipboardList size={18} /> Avis
          </button>
          <button
            className={`nav-item ${adminPage === "views" ? "nav-item-active" : ""}`}
            onClick={() => {
              setAdminPage("views");
              setAdminPanel(null);
              setMobileNav(false);
            }}
          >
            <BarChart3 size={18} /> Vues publiques
          </button>
          <button
            className={`nav-item ${adminPage === "subscriptions" ? "nav-item-active" : ""}`}
            onClick={() => {
              setAdminPage("subscriptions");
              setAdminPanel(null);
              setMobileNav(false);
            }}
          >
            <CircleDollarSign size={18} /> Abonnements
          </button>
          <button
            className="nav-item"
            onClick={() => {
              setShowHome(true);
              setAdminPanel(null);
              setMobileNav(false);
            }}
          >
            <Home size={18} /> Voir l’accueil
          </button>
          <button
            className={`nav-item ${adminPanel === "settings" ? "nav-item-active" : ""}`}
            onClick={() => {
              setSiteSettingsDraft(siteSettings);
              setSiteSettingsError("");
              setSiteSettingsMessage("");
              setRestaurantOrderDraft(restaurants.map((restaurant) => restaurant.id));
              setRestaurantOrderError("");
              setRestaurantOrderMessage("");
              setAdminPanel("settings");
              setMobileNav(false);
            }}
          >
            <Settings size={18} /> Paramètres
          </button>
        </nav>
        <div className="sidebar-bottom">
          <button className="nav-item" onClick={handleLogout}>
            <LogOut size={18} /> Se déconnecter
          </button>
        </div>
      </aside>

      <section className="main-content">
        <div className="page-wrap">
          <button
            className="mobile-menu admin-mobile-menu"
            onClick={() => setMobileNav(!mobileNav)}
            aria-label="Ouvrir le menu"
            aria-controls="admin-sidebar"
            aria-expanded={mobileNav}
          >
            <Menu size={22} />
          </button>
          {isLoading && <div className="notice">Chargement des données...</div>}
          {error && <div className="notice notice-warning">{error}</div>}

          {adminPanel === "settings" ? (
            <section className="site-settings-page">
              <div className="page-heading">
                <div>
                  <span className="eyebrow">PERSONNALISATION</span>
                  <h1>Paramètres du site</h1>
                  <p>Modifiez le logo, les textes d’accueil et les informations destinées aux restaurants suspendus.</p>
                </div>
              </div>
              {isSiteSettingsLoading && (
                <div className="notice" role="status">Chargement des paramètres...</div>
              )}
              {siteSettingsError && (
                <div className="notice notice-warning" role="alert">{siteSettingsError}</div>
              )}
              {siteSettingsMessage && (
                <div className="notice" role="status">{siteSettingsMessage}</div>
              )}
              {!supabase && (
                <div className="notice notice-warning" role="alert">
                  La connexion à la base de données est indisponible : les paramètres ne peuvent pas être enregistrés.
                </div>
              )}
              <form className="site-settings-card" onSubmit={saveSiteSettings}>
                <div className="site-settings-logo-row">
                  <div className="site-logo-preview">
                    {siteSettingsDraft.logo_data ? (
                      <img src={siteSettingsDraft.logo_data} alt="Aperçu du logo" />
                    ) : (
                      <Store size={28} aria-hidden="true" />
                    )}
                  </div>
                  <div className="site-settings-logo-copy">
                    <strong>Logo de la page d’accueil</strong>
                    <span>Choisissez une image (5 Mo maximum).</span>
                    <label className="secondary-button site-logo-upload">
                      <ImagePlus size={16} />
                      Choisir un logo
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleSiteLogoChange}
                      />
                    </label>
                    {siteSettingsDraft.logo_data && (
                      <button
                        className="text-button site-logo-remove"
                        type="button"
                        onClick={() =>
                          setSiteSettingsDraft((current) => ({ ...current, logo_data: null }))
                        }
                      >
                        Retirer le logo
                      </button>
                    )}
                  </div>
                </div>
                <label className="site-settings-field">
                  <span>Titre de l’accueil</span>
                  <input
                    type="text"
                    value={siteSettingsDraft.home_title}
                    maxLength={120}
                    required
                    onChange={(event) => {
                      setSiteSettingsDraft((current) => ({
                        ...current,
                        home_title: event.target.value,
                      }));
                      setSiteSettingsMessage("");
                    }}
                  />
                </label>
                <label className="site-settings-field">
                  <span>Texte sous le titre</span>
                  <textarea
                    value={siteSettingsDraft.home_subtitle}
                    maxLength={400}
                    rows={3}
                    required
                    onChange={(event) => {
                      setSiteSettingsDraft((current) => ({
                        ...current,
                        home_subtitle: event.target.value,
                      }));
                      setSiteSettingsMessage("");
                    }}
                  />
                </label>
                <label className="site-settings-field">
                  <span>Message affiché aux restaurants suspendus</span>
                  <textarea
                    value={siteSettingsDraft.suspension_message}
                    maxLength={1000}
                    rows={4}
                    required
                    onChange={(event) => {
                      setSiteSettingsDraft((current) => ({
                        ...current,
                        suspension_message: event.target.value,
                      }));
                      setSiteSettingsMessage("");
                    }}
                  />
                </label>
                <label className="site-settings-field">
                  <span>Numéro(s) à contacter</span>
                  <textarea
                    value={siteSettingsDraft.suspension_contact_numbers}
                    maxLength={500}
                    rows={3}
                    placeholder="Ex. +221 77 000 00 00 (un numéro par ligne)"
                    onChange={(event) => {
                      setSiteSettingsDraft((current) => ({
                        ...current,
                        suspension_contact_numbers: event.target.value,
                      }));
                      setSiteSettingsMessage("");
                    }}
                  />
                  <small>Vous pouvez saisir plusieurs numéros, séparés par des virgules ou un retour à la ligne.</small>
                </label>
                <div className="site-settings-actions">
                  <button
                    className="secondary-button"
                    type="button"
                    onClick={() => {
                      setSiteSettingsDraft(siteSettings);
                      setSiteSettingsMessage("");
                      setAdminPanel(null);
                    }}
                  >
                    Retour
                  </button>
                  <button
                    className="primary-button"
                    type="submit"
                    disabled={isSavingSiteSettings || isSiteSettingsLoading || !supabase}
                  >
                    {isSavingSiteSettings ? "Enregistrement..." : "Enregistrer"}
                  </button>
                </div>
              </form>
              <section className="site-settings-card restaurant-order-settings" aria-labelledby="restaurant-order-title">
                <div>
                  <span className="eyebrow">ACCUEIL</span>
                  <h2 id="restaurant-order-title">Ordre des restaurants</h2>
                  <p>Choisissez l’ordre d’affichage des restaurants sur la page d’accueil.</p>
                </div>
                {restaurantOrderError && (
                  <div className="notice notice-warning" role="alert">{restaurantOrderError}</div>
                )}
                {restaurantOrderMessage && (
                  <div className="notice" role="status">{restaurantOrderMessage}</div>
                )}
                {restaurants.length === 0 ? (
                  <p className="restaurant-order-empty">Aucun restaurant à réorganiser.</p>
                ) : (
                  <ol className="restaurant-order-list">
                    {restaurantOrderDraft.map((id, index) => {
                      const restaurant = restaurants.find((item) => item.id === id);
                      if (!restaurant) return null;
                      return (
                        <li
                          className="restaurant-order-item"
                          key={restaurant.id}
                          ref={(element) => {
                            if (element) {
                              restaurantOrderItemRefs.current.set(restaurant.id, element);
                            } else {
                              restaurantOrderItemRefs.current.delete(restaurant.id);
                            }
                          }}
                        >
                          <span className="restaurant-order-position">{index + 1}</span>
                          <strong>{restaurant.name}</strong>
                          <div className="restaurant-order-controls">
                            <button
                              className="secondary-button"
                              type="button"
                              onClick={() => moveRestaurantInOrder(restaurant.id, -1)}
                              disabled={isSavingRestaurantOrder || isLoading || index === 0}
                              aria-label={`Monter ${restaurant.name}`}
                            >
                              Monter
                            </button>
                            <button
                              className="secondary-button"
                              type="button"
                              onClick={() => moveRestaurantInOrder(restaurant.id, 1)}
                              disabled={isSavingRestaurantOrder || isLoading || index === restaurantOrderDraft.length - 1}
                              aria-label={`Descendre ${restaurant.name}`}
                            >
                              Descendre
                            </button>
                          </div>
                        </li>
                      );
                    })}
                  </ol>
                )}
                <div className="site-settings-actions">
                  <button
                    className="primary-button"
                    type="button"
                    onClick={() => void saveRestaurantOrder()}
                    disabled={isSavingRestaurantOrder || isLoading || !supabase}
                  >
                    {isSavingRestaurantOrder ? "Enregistrement..." : "Enregistrer l’ordre"}
                  </button>
                </div>
              </section>
            </section>
          ) : (
            <>
              {adminPanel && (
                <div className="notice">
                  Centre d’aide : utilisez les actions des restaurants et des menus pour gérer votre espace.
                  <button className="text-button" type="button" onClick={() => setAdminPanel(null)}>
                    Fermer
                  </button>
                </div>
              )}
              {renderAdminPage()}
            </>
          )}
        </div>
      </section>

      {modal && (
        <div
          className="modal-backdrop admin-restaurant-modal-backdrop"
          role="presentation"
          onMouseDown={(event) =>
            event.target === event.currentTarget && setModal(null)
          }
        >
          <div
            className="modal-card"
            role="dialog"
            aria-modal="true"
            aria-labelledby="modal-title"
          >
            <div className="modal-header">
              <div>
                <div className="eyebrow">
                  {modal === "details"
                    ? "FICHE RESTAURANT"
                    : "GESTION RESTAURANT"}
                </div>
                <h2 id="modal-title">
                  {modal === "add"
                    ? "Ajouter un restaurant"
                    : modal === "edit"
                      ? "Modifier le restaurant"
                      : selected?.name}
                </h2>
              </div>
              <button
                className="close-button"
                onClick={() => setModal(null)}
                aria-label="Fermer"
              >
                <X size={20} />
              </button>
            </div>
            {modal === "details" && selected ? (
              <div className="details-body">
                <div className="details-hero">
                  <div className="restaurant-logo large-logo">
                    {selected.name.slice(0, 1)}
                  </div>
                  <div>
                    <h3>{selected.name}</h3>
                    <span className={`status-pill status-${selected.is_suspended ? "suspended" : selected.status}`}>
                      {selected.is_suspended
                        ? "Suspendu"
                        : selected.status === "open"
                          ? "Ouvert"
                          : "Fermé"}
                    </span>
                  </div>
                </div>
                <div className="detail-list">
                  <div>
                    <span>Adresse</span>
                    <strong>{selected.address}</strong>
                  </div>
                  <div>
                    <span>Téléphone</span>
                    <strong>{selected.phone}</strong>
                  </div>
                  <div>
                    <span>Email</span>
                    <strong>{selected.email}</strong>
                  </div>
                  <div>
                    <span>Position</span>
                    <a
                      href={getRestaurantMapUrl(selected.position, selected.address)}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Voir sur la carte
                    </a>
                  </div>
                </div>
                <div className="modal-actions">
                  <button
                    className="secondary-button"
                    onClick={() => void handleSuspendRestaurant(selected.id)}
                  >
                    {selected.is_suspended ? "Réactiver" : "Suspendre"}
                  </button>
                  <button
                    className="primary-button"
                    onClick={() => openEdit(selected)}
                  >
                    <Pencil size={16} /> Modifier
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={saveRestaurant}>
                <div className="form-grid">
                  <label>
                    Nom du restaurant *
                    <input
                      required
                      value={form.name}
                      onChange={(event) =>
                        setForm({ ...form, name: event.target.value })
                      }
                      placeholder="Ex. Chez Fatou"
                    />
                  </label>
                  <label>
                    Numéro de téléphone *
                    <input
                      required
                      value={form.phone}
                      onChange={(event) =>
                        setForm({ ...form, phone: event.target.value })
                      }
                      placeholder="+221 77 000 00 00"
                    />
                  </label>
                  <label className="full-label">
                    Adresse *
                    <input
                      required
                      value={form.address}
                      onChange={(event) =>
                        setForm({ ...form, address: event.target.value })
                      }
                      placeholder="Quartier, ville"
                    />
                  </label>
                  <label className="full-label">
                    Lien de la position sur la carte *
                    <input
                      required
                      type="url"
                      inputMode="url"
                      value={form.position}
                      onChange={(event) =>
                        setForm({ ...form, position: event.target.value })
                      }
                      placeholder="https://maps.app.goo.gl/..."
                    />
                    <small className="form-hint">
                      Collez le lien de partage Google Maps du restaurant.
                    </small>
                  </label>
                  <label>
                    Photo du restaurant
                    <input type="file" accept="image/*" />
                  </label>
                  <label>
                    Email *
                    <input
                      required
                      type="email"
                      value={form.email}
                      onChange={(event) =>
                        setForm({ ...form, email: event.target.value })
                      }
                      placeholder="contact@restaurant.sn"
                    />
                  </label>
                  <label>
                    Mot de passe initial *
                    <input
                      required={modal === "add"}
                      type="password"
                      placeholder="••••••••"
                    />
                  </label>
                </div>
                <div className="modal-actions">
                  <button
                    type="button"
                    className="text-button"
                    onClick={() => setModal(null)}
                  >
                    Annuler
                  </button>
                  <button type="submit" className="primary-button">
                    {modal === "add"
                      ? "Ajouter le restaurant"
                      : "Enregistrer les changements"}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </main>
  );
}

export default App;
