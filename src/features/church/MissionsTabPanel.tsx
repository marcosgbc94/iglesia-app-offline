import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Banknote,
  Building2,
  Calculator,
  Calendar,
  CalendarDays,
  CheckCircle2,
  Clock,
  FileDown,
  Globe,
  History,
  Package,
  Plus,
  Printer,
  RotateCcw,
  Save,
  Search,
  SearchX,
  SquarePen,
  Trash2,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import { save as saveFileDialog } from "@tauri-apps/plugin-dialog";
import { writeFile } from "@tauri-apps/plugin-fs";
import { api } from "@/lib/tauriApi";
import { formatPersonFullName, normalizeSearchText, sanitizeFilename } from "@/lib/utils";
import {
  exportMissionsReportPdfBytes,
  printMissionsReport,
  type CurrencyTotalRow,
  type MissionGroupSummaryRow,
  type MissionsReportOptions,
} from "@/lib/missionsReportPdf";
import { toIntlLocale, useT } from "@/i18n";
import { useShortcutsStore } from "@/stores/useShortcutsStore";
import { confirmAction } from "@/stores/useConfirmStore";
import { notifySuccess, showErrorDialog } from "@/stores/useNotificationStore";
import { Button, RoundIconButton } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { InputGroupAddon } from "@/components/ui/input-group";
import { ShortcutKbd } from "@/components/ui/kbd";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/primitives";
import { EmptyState } from "@/components/ui/empty-state";
import { TablePagination, useAutoPageSize } from "@/components/ui/table-pagination";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type {
  ChurchMinistry,
  MissionDonation,
  MissionDonationGoodsCategory,
  MissionDonorType,
  MissionPaymentMethod,
  MissionRecipientType,
  Person,
} from "@/types/models";

const CURRENCIES = ["CLP", "USD", "EUR", "ARS", "MXN", "PEN", "COP", "BOB", "PYG", "UYU", "BRL"];
const GOODS_CATEGORIES: MissionDonationGoodsCategory[] = [
  "groceries",
  "household",
  "clothing",
  "other",
];

function getTodayIsoDate(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate()
  ).padStart(2, "0")}`;
}

function formatPersonName(p: Person): string {
  return formatPersonFullName(p);
}

function formatIsoDate(iso: string, locale: string): string {
  const parts = iso.split("-").map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return iso;
  return new Intl.DateTimeFormat(toIntlLocale(locale), {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(parts[0], parts[1] - 1, parts[2]));
}

function formatMoney(amount: number, currency: string, locale: string): string {
  try {
    return new Intl.NumberFormat(toIntlLocale(locale), {
      style: "currency",
      currency,
      maximumFractionDigits: currency === "CLP" || currency === "PYG" ? 0 : 2,
    }).format(amount);
  } catch {
    return `${amount.toLocaleString(toIntlLocale(locale))} ${currency}`;
  }
}

function normalizeSearch(value: string): string {
  return normalizeSearchText(value);
}

interface MissionsTabPanelProps {
  isAdmin: boolean;
  churchName: string;
  people: Person[];
  ministries: ChurchMinistry[];
  donations: MissionDonation[];
  onReload: () => Promise<void>;
}

export const MissionsTabPanel: React.FC<MissionsTabPanelProps> = ({
  isAdmin,
  churchName,
  people,
  ministries,
  donations,
  onReload,
}) => {
  const { t, locale } = useT();
  const focusSearchShortcut = useShortcutsStore((s) => s.shortcuts.focus_search);

  // Filters & trash
  const [showTrash, setShowTrash] = useState(false);
  const [trashedDonations, setTrashedDonations] = useState<MissionDonation[]>([]);
  const [search, setSearch] = useState("");
  const [yearFilter, setYearFilter] = useState<string>("all");
  const [monthFilter, setMonthFilter] = useState<string>("all");
  const [recipientFilter, setRecipientFilter] = useState<string>("all");
  const [sentFilter, setSentFilter] = useState<"all" | "sent" | "pending">("all");
  const [page, setPage] = useState(1);
  const searchRef = useRef<HTMLInputElement | null>(null);
  const tableRef = useRef<HTMLDivElement | null>(null);

  const { pageSize, autoPageSize, isAutoPageSize, setManualPageSize } = useAutoPageSize(tableRef, {
    rowHeight: 62,
    minRows: 4,
    maxRows: 50,
    fallback: 8,
    paddingY: 40,
  });

  // Create form state (right pane)
  const [donationDate, setDonationDate] = useState<string>(() => getTodayIsoDate());
  const [recipientType, setRecipientType] = useState<MissionRecipientType>("person");
  const [recipientPersonUuid, setRecipientPersonUuid] = useState("");
  const [recipientMinistryUuid, setRecipientMinistryUuid] = useState("");
  const [donorType, setDonorType] = useState<MissionDonorType>("church");
  const [donorPersonUuid, setDonorPersonUuid] = useState("");
  const [donorMinistryUuid, setDonorMinistryUuid] = useState("");
  const [includesMoney, setIncludesMoney] = useState(true);
  const [amountStr, setAmountStr] = useState("");
  const [currency, setCurrency] = useState("CLP");
  const [paymentMethod, setPaymentMethod] = useState<MissionPaymentMethod>("transfer");
  const [transferReference, setTransferReference] = useState("");
  const [goodsCategories, setGoodsCategories] = useState<MissionDonationGoodsCategory[]>([]);
  const [goodsDetail, setGoodsDetail] = useState("");
  const [notes, setNotes] = useState("");
  const [sent, setSent] = useState(false);
  const [creating, setCreating] = useState(false);

  // Edit modal state
  const [editing, setEditing] = useState<MissionDonation | null>(null);
  const [editDonationDate, setEditDonationDate] = useState("");
  const [editRecipientType, setEditRecipientType] = useState<MissionRecipientType>("person");
  const [editRecipientPersonUuid, setEditRecipientPersonUuid] = useState("");
  const [editRecipientMinistryUuid, setEditRecipientMinistryUuid] = useState("");
  const [editDonorType, setEditDonorType] = useState<MissionDonorType>("church");
  const [editDonorPersonUuid, setEditDonorPersonUuid] = useState("");
  const [editDonorMinistryUuid, setEditDonorMinistryUuid] = useState("");
  const [editIncludesMoney, setEditIncludesMoney] = useState(true);
  const [editAmountStr, setEditAmountStr] = useState("");
  const [editCurrency, setEditCurrency] = useState("CLP");
  const [editPaymentMethod, setEditPaymentMethod] = useState<MissionPaymentMethod>("transfer");
  const [editTransferReference, setEditTransferReference] = useState("");
  const [editGoodsCategories, setEditGoodsCategories] = useState<MissionDonationGoodsCategory[]>([]);
  const [editGoodsDetail, setEditGoodsDetail] = useState("");
  const [editNotes, setEditNotes] = useState("");
  const [editSent, setEditSent] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);

  // Financial Summary / Totals Modal state
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [sumYear, setSumYear] = useState<string>("all");
  const [sumMonth, setSumMonth] = useState<string>("all");
  const [sumRecipient, setSumRecipient] = useState<string>("all");
  const [sumOnlySent, setSumOnlySent] = useState(false);
  const [exportingSummary, setExportingSummary] = useState(false);

  const goodsLabel = (cat: MissionDonationGoodsCategory) => {
    switch (cat) {
      case "groceries":
        return t("churchAdmin.goodsGroceries");
      case "household":
        return t("churchAdmin.goodsHousehold");
      case "clothing":
        return t("churchAdmin.goodsClothing");
      default:
        return t("churchAdmin.goodsOther");
    }
  };

  // Sort missionary people first, then remaining active people
  const sortedRecipientPeople = useMemo(() => {
    const active = people.filter((p) => p.active);
    return [...active].sort((a, b) => {
      const aMiss = a.roles.some((r) => r.key === "misionero") ? 0 : 1;
      const bMiss = b.roles.some((r) => r.key === "misionero") ? 0 : 1;
      if (aMiss !== bMiss) return aMiss - bMiss;
      return formatPersonName(a).localeCompare(formatPersonName(b));
    });
  }, [people]);

  // Sort missionary ministries/groups first
  const sortedRecipientMinistries = useMemo(() => {
    const active = ministries.filter((m) => m.active);
    return [...active].sort((a, b) => {
      const aMiss = a.isMissionary ? 0 : 1;
      const bMiss = b.isMissionary ? 0 : 1;
      if (aMiss !== bMiss) return aMiss - bMiss;
      return a.name.localeCompare(b.name);
    });
  }, [ministries]);

  const availableYears = useMemo(() => {
    const set = new Set<string>();
    for (const d of donations) {
      const y = d.donationDate.slice(0, 4);
      if (/^\d{4}$/.test(y)) set.add(y);
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [donations]);

  const monthOptions = useMemo(() => {
    const fmt = new Intl.DateTimeFormat(toIntlLocale(locale), { month: "long" });
    return Array.from({ length: 12 }, (_, idx) => ({
      value: String(idx + 1).padStart(2, "0"),
      label: fmt.format(new Date(2026, idx, 1)),
    }));
  }, [locale]);

  const recipientFilterOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const d of donations) {
      const key =
        d.recipientType === "ministry"
          ? `m:${d.recipientMinistryUuid ?? d.recipientName}`
          : `p:${d.recipientPersonUuid ?? d.recipientName}`;
      if (!map.has(key)) {
        map.set(key, d.recipientName);
      }
    }
    return Array.from(map.entries()).sort((a, b) => a[1].localeCompare(b[1]));
  }, [donations]);

  const loadTrash = async () => {
    try {
      const list = await api.listMissionDonations(true);
      setTrashedDonations(list);
    } catch {
      setTrashedDonations([]);
    }
  };

  useEffect(() => {
    if (showTrash) {
      void loadTrash();
    }
  }, [showTrash]);

  const sourceDonations = showTrash ? trashedDonations : donations;

  const filteredDonations = useMemo(() => {
    const q = normalizeSearch(search);
    return sourceDonations.filter((d) => {
      if (yearFilter !== "all" && !d.donationDate.startsWith(yearFilter)) return false;
      if (monthFilter !== "all" && d.donationDate.slice(5, 7) !== monthFilter) return false;
      if (sentFilter === "sent" && !d.sent) return false;
      if (sentFilter === "pending" && d.sent) return false;
      if (recipientFilter !== "all") {
        const key =
          d.recipientType === "ministry"
            ? `m:${d.recipientMinistryUuid ?? d.recipientName}`
            : `p:${d.recipientPersonUuid ?? d.recipientName}`;
        if (key !== recipientFilter) return false;
      }
      if (!q) return true;
      const hay = [
        d.donationDate,
        d.recipientName,
        d.donorName ?? churchName,
        d.currency ?? "",
        d.amount ? String(d.amount) : "",
        d.transferReference ?? "",
        ...d.goodsCategories.map(goodsLabel),
        d.goodsDetail ?? "",
        d.notes ?? "",
      ].join(" ");
      return normalizeSearch(hay).includes(q);
    });
  }, [sourceDonations, search, yearFilter, monthFilter, sentFilter, recipientFilter, churchName, t]);

  const totalPages = Math.max(1, Math.ceil(filteredDonations.length / pageSize));
  useEffect(() => {
    if (page > totalPages) setPage(totalPages);
  }, [page, totalPages]);

  const paginatedDonations = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filteredDonations.slice(start, start + pageSize);
  }, [filteredDonations, page, pageSize]);

  const hasFilters =
    Boolean(search.trim()) ||
    yearFilter !== "all" ||
    monthFilter !== "all" ||
    recipientFilter !== "all" ||
    sentFilter !== "all";

  const openSummaryModal = () => {
    setSumYear(yearFilter);
    setSumMonth(monthFilter);
    setSumRecipient(recipientFilter);
    setSumOnlySent(sentFilter === "sent");
    setSummaryOpen(true);
  };

  const summaryFilteredAllDonations = useMemo(() => {
    return donations.filter((d) => {
      if (sumOnlySent && !d.sent) return false;
      if (sumYear !== "all" && !d.donationDate.startsWith(sumYear)) return false;
      if (sumMonth !== "all" && d.donationDate.slice(5, 7) !== sumMonth) return false;
      if (sumRecipient !== "all") {
        const key =
          d.recipientType === "ministry"
            ? `m:${d.recipientMinistryUuid ?? d.recipientName}`
            : `p:${d.recipientPersonUuid ?? d.recipientName}`;
        if (key !== sumRecipient) return false;
      }
      return true;
    });
  }, [donations, sumYear, sumMonth, sumRecipient, sumOnlySent]);

  const summaryFilteredMoneyDonations = useMemo(
    () =>
      summaryFilteredAllDonations.filter(
        (d) => d.includesMoney && d.amount !== null && d.amount !== undefined && d.amount > 0
      ),
    [summaryFilteredAllDonations]
  );

  const summaryGoodsCounts = useMemo(() => {
    const counts = new Map<MissionDonationGoodsCategory, number>();
    for (const d of summaryFilteredAllDonations) {
      for (const cat of d.goodsCategories ?? []) {
        counts.set(cat, (counts.get(cat) ?? 0) + 1);
      }
    }
    return GOODS_CATEGORIES.filter((cat) => (counts.get(cat) ?? 0) > 0).map((cat) => ({
      category: cat,
      label: goodsLabel(cat),
      count: counts.get(cat) ?? 0,
    }));
  }, [summaryFilteredAllDonations, t]);

  const summaryReportData = useMemo(() => {
    const currencyAcc = new Map<
      string,
      { total: number; cash: number; transfer: number; count: number }
    >();
    const byRecipientAcc = new Map<
      string,
      { label: string; sublabel: string; count: number; byCur: Map<string, number> }
    >();
    const byMonthAcc = new Map<
      string,
      { ym: string; count: number; byCur: Map<string, number> }
    >();

    for (const d of summaryFilteredMoneyDonations) {
      const cur = (d.currency || "CLP").toUpperCase();
      const amt = d.amount ?? 0;

      const cRow = currencyAcc.get(cur) ?? { total: 0, cash: 0, transfer: 0, count: 0 };
      cRow.total += amt;
      cRow.count += 1;
      if (d.paymentMethod === "cash") cRow.cash += amt;
      else cRow.transfer += amt;
      currencyAcc.set(cur, cRow);

      const recKey =
        d.recipientType === "ministry"
          ? `m:${d.recipientMinistryUuid ?? d.recipientName}`
          : `p:${d.recipientPersonUuid ?? d.recipientName}`;
      const recSub =
        d.recipientType === "ministry"
          ? d.recipientMinistryKind === "group"
            ? t("churchAdmin.kindGroup")
            : t("churchAdmin.kindMinistry")
          : t("churchAdmin.badgeMissionary");
      const rRow = byRecipientAcc.get(recKey) ?? {
        label: d.recipientName,
        sublabel: recSub,
        count: 0,
        byCur: new Map<string, number>(),
      };
      rRow.count += 1;
      rRow.byCur.set(cur, (rRow.byCur.get(cur) ?? 0) + amt);
      byRecipientAcc.set(recKey, rRow);

      const ym = d.donationDate.slice(0, 7);
      const mRow = byMonthAcc.get(ym) ?? { ym, count: 0, byCur: new Map<string, number>() };
      mRow.count += 1;
      mRow.byCur.set(cur, (mRow.byCur.get(cur) ?? 0) + amt);
      byMonthAcc.set(ym, mRow);
    }

    const formatCurMap = (m: Map<string, number>) =>
      Array.from(m.entries())
        .sort((a, b) => a[0].localeCompare(b[0]))
        .map(([c, v]) => formatMoney(v, c, locale))
        .join(" · ");

    const currencyTotals: CurrencyTotalRow[] = Array.from(currencyAcc.entries())
      .sort((a, b) => b[1].total - a[1].total)
      .map(([cur, v]) => ({
        currency: cur,
        totalFormatted: formatMoney(v.total, cur, locale),
        cashFormatted: v.cash > 0 ? formatMoney(v.cash, cur, locale) : null,
        transferFormatted: v.transfer > 0 ? formatMoney(v.transfer, cur, locale) : null,
        count: v.count,
      }));

    const byRecipient: MissionGroupSummaryRow[] = Array.from(byRecipientAcc.values())
      .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
      .map((r) => ({
        label: r.label,
        sublabel: r.sublabel,
        count: r.count,
        totalsText: formatCurMap(r.byCur),
      }));

    const monthFmt = new Intl.DateTimeFormat(toIntlLocale(locale), {
      month: "long",
      year: "numeric",
    });
    const byMonth: MissionGroupSummaryRow[] = Array.from(byMonthAcc.values())
      .sort((a, b) => b.ym.localeCompare(a.ym))
      .map((m) => {
        const [yy, mm] = m.ym.split("-").map(Number);
        const label =
          Number.isFinite(yy) && Number.isFinite(mm)
            ? monthFmt.format(new Date(yy, mm - 1, 1))
            : m.ym;
        return {
          label: label.charAt(0).toUpperCase() + label.slice(1),
          count: m.count,
          totalsText: formatCurMap(m.byCur),
        };
      });

    return { currencyTotals, byRecipient, byMonth };
  }, [summaryFilteredMoneyDonations, locale, t]);

  const buildSummaryPdfOptions = (): MissionsReportOptions => {
    const periodParts: string[] = [];
    if (sumMonth !== "all") {
      const mObj = monthOptions.find((m) => m.value === sumMonth);
      if (mObj) periodParts.push(mObj.label);
    }
    if (sumYear !== "all") periodParts.push(sumYear);
    const periodLabel =
      periodParts.length > 0 ? periodParts.join(" ") : t("churchAdmin.filterAllYears");

    const recEntry = recipientFilterOptions.find(([k]) => k === sumRecipient);
    const recipientLabel = recEntry ? recEntry[1] : t("churchAdmin.filterAllRecipients");

    return {
      churchName,
      title: t("churchAdmin.missionSummaryTitle"),
      periodLabel,
      recipientLabel,
      generatedAtLabel: new Date().toLocaleDateString(toIntlLocale(locale)),
      onlySentLabel: sumOnlySent ? t("churchAdmin.missionOnlySentToggle") : null,
      totalDonationCount: summaryFilteredMoneyDonations.length,
      currencyTotals: summaryReportData.currencyTotals,
      byRecipient: summaryReportData.byRecipient,
      byMonth: summaryReportData.byMonth,
      goodsSummary: summaryGoodsCounts.map((g) => ({ label: g.label, count: g.count })),
      labels: {
        grandTotal: t("churchAdmin.missionGrandTotalLabel"),
        cash: t("churchAdmin.missionPaymentCash"),
        transfer: t("churchAdmin.missionPaymentTransfer"),
        byRecipient: t("churchAdmin.missionByRecipientTitle"),
        byMonth: t("churchAdmin.missionByMonthTitle"),
        goodsSummary: t("churchAdmin.missionGoodsSummaryTitle"),
        colCount: t("churchAdmin.missionColCount"),
        colTotal: t("churchAdmin.missionColTotal"),
        footer: t("churchAdmin.missionsTitle"),
      },
    };
  };

  const handleExportSummaryPdf = async () => {
    setExportingSummary(true);
    try {
      const safeName = sanitizeFilename(churchName, "misiones");
      const targetPath = await saveFileDialog({
        defaultPath: `${safeName}_resumen_misiones.pdf`,
        filters: [{ name: t("setlistsExtra.pdfFilterName"), extensions: ["pdf"] }],
      });
      if (!targetPath) return;
      const pdfBytes = exportMissionsReportPdfBytes(buildSummaryPdfOptions());
      await writeFile(targetPath, pdfBytes);
      notifySuccess(
        t("churchAdmin.missionSummaryPdfExportedTitle"),
        t("churchAdmin.posterPdfExportedDesc", { path: targetPath })
      );
    } catch (err) {
      showErrorDialog(t("churchAdmin.missionSummaryPdfError"), err);
    } finally {
      setExportingSummary(false);
    }
  };

  const handlePrintSummary = () => {
    try {
      printMissionsReport(buildSummaryPdfOptions());
    } catch (err) {
      showErrorDialog(t("churchAdmin.missionSummaryPrintError"), err);
    }
  };

  const toggleGoods = (
    list: MissionDonationGoodsCategory[],
    cat: MissionDonationGoodsCategory
  ): MissionDonationGoodsCategory[] =>
    list.includes(cat) ? list.filter((c) => c !== cat) : [...list, cat];

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedAmount = includesMoney ? Number(amountStr.replace(",", ".")) : null;
    setCreating(true);
    try {
      await api.saveMissionDonation({
        uuid: null,
        donationDate: donationDate.trim() || null,
        recipientType,
        recipientPersonUuid: recipientType === "person" ? recipientPersonUuid || null : null,
        recipientMinistryUuid: recipientType === "ministry" ? recipientMinistryUuid || null : null,
        donorType,
        donorPersonUuid: donorType === "person" ? donorPersonUuid || null : null,
        donorMinistryUuid: donorType === "ministry" ? donorMinistryUuid || null : null,
        includesMoney,
        amount: includesMoney && Number.isFinite(parsedAmount) ? parsedAmount : null,
        currency: includesMoney ? currency : null,
        paymentMethod: includesMoney ? paymentMethod : null,
        transferReference:
          includesMoney && paymentMethod === "transfer" ? transferReference.trim() || null : null,
        goodsCategories,
        goodsDetail: goodsDetail.trim() || null,
        notes: notes.trim() || null,
        sent,
      });
      notifySuccess(t("churchAdmin.missionCreatedTitle"));
      setDonationDate(getTodayIsoDate());
      setAmountStr("");
      setTransferReference("");
      setGoodsCategories([]);
      setGoodsDetail("");
      setNotes("");
      setSent(false);
      await onReload();
    } catch (err) {
      showErrorDialog(t("churchAdmin.missionSaveError"), err);
    } finally {
      setCreating(false);
    }
  };

  const openEdit = (d: MissionDonation) => {
    setEditing(d);
    setEditDonationDate(d.donationDate);
    setEditRecipientType(d.recipientType);
    setEditRecipientPersonUuid(d.recipientPersonUuid ?? "");
    setEditRecipientMinistryUuid(d.recipientMinistryUuid ?? "");
    setEditDonorType(d.donorType);
    setEditDonorPersonUuid(d.donorPersonUuid ?? "");
    setEditDonorMinistryUuid(d.donorMinistryUuid ?? "");
    setEditIncludesMoney(d.includesMoney);
    setEditAmountStr(d.amount !== null && d.amount !== undefined ? String(d.amount) : "");
    setEditCurrency(d.currency || "CLP");
    setEditPaymentMethod(d.paymentMethod || "transfer");
    setEditTransferReference(d.transferReference ?? "");
    setEditGoodsCategories(d.goodsCategories ?? []);
    setEditGoodsDetail(d.goodsDetail ?? "");
    setEditNotes(d.notes ?? "");
    setEditSent(d.sent);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    const parsedAmount = editIncludesMoney ? Number(editAmountStr.replace(",", ".")) : null;
    setSavingEdit(true);
    try {
      await api.saveMissionDonation({
        uuid: editing.uuid,
        donationDate: editDonationDate.trim() || editing.donationDate,
        recipientType: editRecipientType,
        recipientPersonUuid:
          editRecipientType === "person" ? editRecipientPersonUuid || null : null,
        recipientMinistryUuid:
          editRecipientType === "ministry" ? editRecipientMinistryUuid || null : null,
        donorType: editDonorType,
        donorPersonUuid: editDonorType === "person" ? editDonorPersonUuid || null : null,
        donorMinistryUuid: editDonorType === "ministry" ? editDonorMinistryUuid || null : null,
        includesMoney: editIncludesMoney,
        amount: editIncludesMoney && Number.isFinite(parsedAmount) ? parsedAmount : null,
        currency: editIncludesMoney ? editCurrency : null,
        paymentMethod: editIncludesMoney ? editPaymentMethod : null,
        transferReference:
          editIncludesMoney && editPaymentMethod === "transfer"
            ? editTransferReference.trim() || null
            : null,
        goodsCategories: editGoodsCategories,
        goodsDetail: editGoodsDetail.trim() || null,
        notes: editNotes.trim() || null,
        sent: editSent,
      });
      notifySuccess(t("churchAdmin.missionUpdatedTitle"));
      setEditing(null);
      await onReload();
    } catch (err) {
      showErrorDialog(t("churchAdmin.missionSaveError"), err);
    } finally {
      setSavingEdit(false);
    }
  };

  const handleToggleSent = async (d: MissionDonation, nextSent: boolean) => {
    try {
      await api.toggleMissionDonationSent(d.uuid, nextSent);
      notifySuccess(
        t("churchAdmin.missionUpdatedTitle"),
        nextSent ? t("churchAdmin.missionSentYes") : t("churchAdmin.missionSentPending")
      );
      await onReload();
    } catch (err) {
      showErrorDialog(t("churchAdmin.missionSaveError"), err);
    }
  };

  const handleDelete = async (d: MissionDonation) => {
    const ok = await confirmAction({
      title: t("churchAdmin.deleteMissionConfirmTitle", { name: d.recipientName }),
      description: t("churchAdmin.deleteMissionConfirmDesc"),
      confirmLabel: t("common.delete"),
      variant: "destructive",
    });
    if (!ok) return;
    try {
      await api.deleteMissionDonation(d.uuid);
      notifySuccess(t("churchAdmin.missionDeletedTitle"), d.recipientName);
      await onReload();
      if (showTrash) await loadTrash();
    } catch (err) {
      showErrorDialog(t("churchAdmin.missionDeleteError"), err);
    }
  };

  const handleRestore = async (d: MissionDonation) => {
    try {
      await api.restoreMissionDonation(d.uuid);
      await Promise.all([onReload(), loadTrash()]);
      notifySuccess(t("churchAdmin.restoredTitle"), d.recipientName);
    } catch (err) {
      showErrorDialog(t("churchAdmin.restoreError"), err);
    }
  };

  const canSubmitCreate =
    ((recipientType === "person" && Boolean(recipientPersonUuid)) ||
      (recipientType === "ministry" && Boolean(recipientMinistryUuid))) &&
    (donorType === "church" ||
      (donorType === "person" && Boolean(donorPersonUuid)) ||
      (donorType === "ministry" && Boolean(donorMinistryUuid))) &&
    ((includesMoney && Number(amountStr.replace(",", ".")) > 0) || goodsCategories.length > 0);

  return (
    <div
      className={`flex-1 min-h-0 grid gap-2 overflow-hidden ${
        isAdmin
          ? "grid-cols-1 lg:grid-cols-[minmax(0,1fr)_clamp(350px,35%,440px)]"
          : "grid-cols-1"
      }`}
    >
      {/* LEFT: Header (Title + Icon Filters + Totals Icon + Search) + Rounded Table */}
      <div className="min-h-0 flex flex-col overflow-hidden">
        <div className="px-5 py-3 flex items-center justify-between gap-2.5 shrink-0 flex-wrap">
          <div className="flex items-center gap-2 min-w-0">
            <Globe className="h-4 w-4 text-primary shrink-0" />
            <h3 className="text-xs font-bold truncate">{t("churchAdmin.missionsTitle")}</h3>
            <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground tabular-nums shrink-0">
              {filteredDonations.length}
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
            {/* Year filter icon */}
            <DropdownMenu>
              <Tooltip>
                <TooltipTrigger asChild>
                  <DropdownMenuTrigger asChild>
                    <RoundIconButton
                      size="sm"
                      active={yearFilter !== "all"}
                      tone={yearFilter !== "all" ? "primary" : "default"}
                      aria-label={t("churchAdmin.filterAllYears")}
                    >
                      <Calendar className="h-3.5 w-3.5" />
                    </RoundIconButton>
                  </DropdownMenuTrigger>
                </TooltipTrigger>
                <TooltipContent>
                  {yearFilter === "all" ? t("churchAdmin.filterAllYears") : yearFilter}
                </TooltipContent>
              </Tooltip>
              <DropdownMenuContent align="end" className="w-40 max-h-60 overflow-y-auto">
                <DropdownMenuItem
                  onSelect={() => {
                    setYearFilter("all");
                    setPage(1);
                  }}
                  className={yearFilter === "all" ? "font-semibold text-primary" : ""}
                >
                  {t("churchAdmin.filterAllYears")}
                </DropdownMenuItem>
                {availableYears.map((y) => (
                  <DropdownMenuItem
                    key={y}
                    onSelect={() => {
                      setYearFilter(y);
                      setPage(1);
                    }}
                    className={yearFilter === y ? "font-semibold text-primary" : ""}
                  >
                    {y}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>

            {/* Month filter icon */}
            <DropdownMenu>
              <Tooltip>
                <TooltipTrigger asChild>
                  <DropdownMenuTrigger asChild>
                    <RoundIconButton
                      size="sm"
                      active={monthFilter !== "all"}
                      tone={monthFilter !== "all" ? "primary" : "default"}
                      aria-label={t("churchAdmin.filterAllMonths")}
                    >
                      <CalendarDays className="h-3.5 w-3.5" />
                    </RoundIconButton>
                  </DropdownMenuTrigger>
                </TooltipTrigger>
                <TooltipContent className="capitalize">
                  {monthFilter === "all"
                    ? t("churchAdmin.filterAllMonths")
                    : monthOptions.find((m) => m.value === monthFilter)?.label ?? monthFilter}
                </TooltipContent>
              </Tooltip>
              <DropdownMenuContent align="end" className="w-44 max-h-64 overflow-y-auto">
                <DropdownMenuItem
                  onSelect={() => {
                    setMonthFilter("all");
                    setPage(1);
                  }}
                  className={monthFilter === "all" ? "font-semibold text-primary" : ""}
                >
                  {t("churchAdmin.filterAllMonths")}
                </DropdownMenuItem>
                {monthOptions.map((m) => (
                  <DropdownMenuItem
                    key={m.value}
                    onSelect={() => {
                      setMonthFilter(m.value);
                      setPage(1);
                    }}
                    className={`capitalize ${
                      monthFilter === m.value ? "font-semibold text-primary" : ""
                    }`}
                  >
                    {m.label}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>

            {/* Recipient filter icon */}
            <DropdownMenu>
              <Tooltip>
                <TooltipTrigger asChild>
                  <DropdownMenuTrigger asChild>
                    <RoundIconButton
                      size="sm"
                      active={recipientFilter !== "all"}
                      tone={recipientFilter !== "all" ? "primary" : "default"}
                      aria-label={t("churchAdmin.filterAllRecipients")}
                    >
                      <UserCheck className="h-3.5 w-3.5" />
                    </RoundIconButton>
                  </DropdownMenuTrigger>
                </TooltipTrigger>
                <TooltipContent>
                  {recipientFilter === "all"
                    ? t("churchAdmin.filterAllRecipients")
                    : recipientFilterOptions.find(([k]) => k === recipientFilter)?.[1] ??
                      t("churchAdmin.filterAllRecipients")}
                </TooltipContent>
              </Tooltip>
              <DropdownMenuContent align="end" className="w-52 max-h-64 overflow-y-auto">
                <DropdownMenuItem
                  onSelect={() => {
                    setRecipientFilter("all");
                    setPage(1);
                  }}
                  className={recipientFilter === "all" ? "font-semibold text-primary" : ""}
                >
                  {t("churchAdmin.filterAllRecipients")}
                </DropdownMenuItem>
                {recipientFilterOptions.map(([key, name]) => (
                  <DropdownMenuItem
                    key={key}
                    onSelect={() => {
                      setRecipientFilter(key);
                      setPage(1);
                    }}
                    className={recipientFilter === key ? "font-semibold text-primary" : ""}
                  >
                    <span className="truncate">{name}</span>
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>

            {/* Sent status filter icon */}
            <DropdownMenu>
              <Tooltip>
                <TooltipTrigger asChild>
                  <DropdownMenuTrigger asChild>
                    <RoundIconButton
                      size="sm"
                      active={sentFilter !== "all"}
                      tone={sentFilter !== "all" ? "primary" : "default"}
                      aria-label={t("churchAdmin.filterAllSentStates")}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                    </RoundIconButton>
                  </DropdownMenuTrigger>
                </TooltipTrigger>
                <TooltipContent>
                  {sentFilter === "all"
                    ? t("churchAdmin.filterAllSentStates")
                    : sentFilter === "sent"
                      ? t("churchAdmin.missionSentYes")
                      : t("churchAdmin.missionSentPending")}
                </TooltipContent>
              </Tooltip>
              <DropdownMenuContent align="end" className="w-44">
                <DropdownMenuItem
                  onSelect={() => {
                    setSentFilter("all");
                    setPage(1);
                  }}
                  className={sentFilter === "all" ? "font-semibold text-primary" : ""}
                >
                  {t("churchAdmin.filterAllSentStates")}
                </DropdownMenuItem>
                <DropdownMenuItem
                  onSelect={() => {
                    setSentFilter("sent");
                    setPage(1);
                  }}
                  className={sentFilter === "sent" ? "font-semibold text-primary" : ""}
                >
                  {t("churchAdmin.missionSentYes")}
                </DropdownMenuItem>
                <DropdownMenuItem
                  onSelect={() => {
                    setSentFilter("pending");
                    setPage(1);
                  }}
                  className={sentFilter === "pending" ? "font-semibold text-primary" : ""}
                >
                  {t("churchAdmin.missionSentPending")}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>

            {hasFilters && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <RoundIconButton
                    size="sm"
                    onClick={() => {
                      setSearch("");
                      setYearFilter("all");
                      setMonthFilter("all");
                      setRecipientFilter("all");
                      setSentFilter("all");
                      setPage(1);
                    }}
                    aria-label={t("hymnalExtra.clearFiltersBtn")}
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                  </RoundIconButton>
                </TooltipTrigger>
                <TooltipContent>{t("hymnalExtra.clearFiltersBtn")}</TooltipContent>
              </Tooltip>
            )}

            {/* Trash toggle (Admin only) */}
            {isAdmin && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <RoundIconButton
                    size="sm"
                    active={showTrash}
                    tone={showTrash ? "amber" : "default"}
                    onClick={() => {
                      setShowTrash((prev) => !prev);
                      setPage(1);
                    }}
                    aria-label={
                      showTrash
                        ? t("churchAdmin.viewActiveTooltip")
                        : t("churchAdmin.viewTrashTooltip")
                    }
                  >
                    <History className="h-3.5 w-3.5" />
                  </RoundIconButton>
                </TooltipTrigger>
                <TooltipContent>
                  {showTrash
                    ? t("churchAdmin.viewActiveTooltip")
                    : t("churchAdmin.viewTrashTooltip")}
                </TooltipContent>
              </Tooltip>
            )}

            {/* Totals / Financial Summary modal icon */}
            <Tooltip>
              <TooltipTrigger asChild>
                <RoundIconButton
                  size="sm"
                  active
                  tone="primary"
                  onClick={openSummaryModal}
                  aria-label={t("churchAdmin.missionSummaryBtn")}
                >
                  <Calculator className="h-3.5 w-3.5" />
                </RoundIconButton>
              </TooltipTrigger>
              <TooltipContent>{t("churchAdmin.missionSummaryBtn")}</TooltipContent>
            </Tooltip>

            <div className="relative w-48 sm:w-56 shrink-0 ml-0.5">
              <Input
                ref={searchRef}
                data-global-search="true"
                leftIcon={<Search />}
                rightAddon={
                  !search ? (
                    <InputGroupAddon align="inline-end">
                      <ShortcutKbd combo={focusSearchShortcut} />
                    </InputGroupAddon>
                  ) : undefined
                }
                groupClassName="w-full rounded-full"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder={t("churchAdmin.searchMissionsPlaceholder")}
              />
              {search && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch("");
                    setPage(1);
                  }}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground p-0.5"
                  aria-label={t("hymnalExtra.clearBtn")}
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Rounded Table Container */}
        <div className="px-5 pb-5 pt-2 flex-1 min-h-0 flex flex-col overflow-hidden">
          <div className="rounded-xl border border-border/70 bg-background/70 flex-1 min-h-0 flex flex-col overflow-hidden">
            <div
              className={`surface-table-header grid items-center shrink-0 ${
                isAdmin
                  ? "grid-cols-[minmax(150px,1.15fr)_minmax(170px,1.35fr)_minmax(110px,0.85fr)_118px_72px]"
                  : "grid-cols-[minmax(160px,1.15fr)_minmax(180px,1.35fr)_minmax(120px,0.85fr)_100px]"
              }`}
            >
              <div>{t("churchAdmin.colMissionDateRecipient")}</div>
              <div>{t("churchAdmin.colMissionDonation")}</div>
              <div>{t("churchAdmin.colMissionDonor")}</div>
              <div className="text-center">{t("churchAdmin.colMissionSent")}</div>
              {isAdmin && <div className="text-right">{t("churchAdmin.colActions")}</div>}
            </div>

            <div ref={tableRef} className="flex-1 min-h-0 overflow-y-auto divide-y divide-border/60">
              {paginatedDonations.length === 0 ? (
                <div className="h-full flex items-center justify-center p-6">
                  <EmptyState
                    compact
                    icon={
                      showTrash ? (
                        <History className="h-5 w-5" />
                      ) : hasFilters ? (
                        <SearchX className="h-5 w-5" />
                      ) : (
                        <Globe className="h-5 w-5" />
                      )
                    }
                    title={
                      showTrash
                        ? t("churchAdmin.trashEmptyTitle")
                        : hasFilters
                          ? t("planner.noMatchesTitle")
                          : t("churchAdmin.emptyMissionsTitle")
                    }
                    description={
                      showTrash
                        ? t("churchAdmin.trashEmptyDesc")
                        : hasFilters
                          ? t("planner.noMatchesDesc")
                          : t("churchAdmin.emptyMissionsDesc")
                    }
                    action={
                      hasFilters ? (
                        <Button
                          size="sm"
                          variant="outlinePrimary"
                          onClick={() => {
                            setSearch("");
                            setYearFilter("all");
                            setMonthFilter("all");
                            setRecipientFilter("all");
                            setPage(1);
                          }}
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          {t("hymnalExtra.clearFiltersBtn")}
                        </Button>
                      ) : undefined
                    }
                  />
                </div>
              ) : (
                paginatedDonations.map((d) => (
                  <div
                    key={d.uuid}
                    className={`grid items-center px-5 py-3 hover:bg-accent/40 transition-colors ${
                      isAdmin
                        ? "grid-cols-[minmax(150px,1.15fr)_minmax(170px,1.35fr)_minmax(110px,0.85fr)_118px_72px]"
                        : "grid-cols-[minmax(160px,1.15fr)_minmax(180px,1.35fr)_minmax(120px,0.85fr)_100px]"
                    }`}
                  >
                    {/* DATE / RECIPIENT */}
                    <div className="min-w-0 pr-3 space-y-1">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="text-xs font-semibold truncate">{d.recipientName}</span>
                        <span className="inline-flex items-center rounded-full bg-muted px-1.5 py-0 text-[9.5px] font-medium text-muted-foreground border border-border/70 shrink-0">
                          {d.recipientType === "ministry"
                            ? d.recipientMinistryKind === "group"
                              ? t("churchAdmin.kindGroup")
                              : t("churchAdmin.kindMinistry")
                            : t("churchAdmin.badgeMissionary")}
                        </span>
                      </div>
                      <div className="inline-flex items-center gap-1 text-[10.5px] text-muted-foreground tabular-nums">
                        <Clock className="h-3 w-3 shrink-0" />
                        <span>{formatIsoDate(d.donationDate, locale)}</span>
                      </div>
                    </div>

                    {/* DONATION (Money + Goods) */}
                    <div className="min-w-0 pr-3 space-y-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {d.includesMoney && d.amount !== null && d.amount !== undefined && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 px-2 py-0 text-[10.5px] font-bold tabular-nums">
                            <Banknote className="h-3 w-3 shrink-0" />
                            <span>{formatMoney(d.amount, d.currency || "CLP", locale)}</span>
                            <span className="font-normal opacity-80">
                              ·{" "}
                              {d.paymentMethod === "transfer"
                                ? t("churchAdmin.missionPaymentTransfer")
                                : t("churchAdmin.missionPaymentCash")}
                            </span>
                          </span>
                        )}
                        {d.goodsCategories.map((cat) => (
                          <span
                            key={cat}
                            className="inline-flex items-center gap-1 rounded-full bg-amber-500/12 text-amber-600 dark:text-amber-400 border border-amber-500/30 px-2 py-0 text-[10px] font-semibold"
                          >
                            <Package className="h-2.5 w-2.5 shrink-0" />
                            {goodsLabel(cat)}
                          </span>
                        ))}
                      </div>
                      {(d.transferReference || d.goodsDetail || d.notes) && (
                        <div className="text-[10.5px] text-muted-foreground truncate">
                          {[
                            d.transferReference ? `#${d.transferReference}` : null,
                            d.goodsDetail,
                            d.notes,
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </div>
                      )}
                    </div>

                    {/* DONOR */}
                    <div className="min-w-0 pr-2 flex items-center gap-1.5 text-xs">
                      {d.donorType === "church" ? (
                        <>
                          <Building2 className="h-3.5 w-3.5 text-primary shrink-0" />
                          <span className="truncate font-medium">
                            {t("churchAdmin.missionDonorChurch")}
                          </span>
                        </>
                      ) : (
                        <>
                          <Users className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                          <span className="truncate">{d.donorName || "—"}</span>
                        </>
                      )}
                    </div>

                    {/* SENT CONFIRMATION */}
                    <div className="flex items-center justify-center gap-2">
                      {isAdmin && (
                        <Switch
                          checked={d.sent}
                          onCheckedChange={(checked) => void handleToggleSent(d, checked)}
                          aria-label={t("churchAdmin.colMissionSent")}
                        />
                      )}
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-medium border ${
                          d.sent
                            ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30"
                            : "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/30"
                        }`}
                      >
                        {d.sent && <CheckCircle2 className="h-2.5 w-2.5 shrink-0" />}
                        {d.sent
                          ? t("churchAdmin.missionSentYes")
                          : t("churchAdmin.missionSentPending")}
                      </span>
                    </div>

                    {/* ACTIONS */}
                    {isAdmin && (
                      <div className="flex items-center justify-end gap-1">
                        {showTrash ? (
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-7 w-7 text-primary hover:text-primary"
                            title={t("churchAdmin.restoreBtn")}
                            aria-label={t("churchAdmin.restoreBtn")}
                            onClick={() => void handleRestore(d)}
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                          </Button>
                        ) : (
                          <>
                            <Button
                              size="icon"
                              variant="ghost"
                              className="h-7 w-7 text-muted-foreground hover:text-foreground"
                              title={t("common.edit")}
                              aria-label={t("common.edit")}
                              onClick={() => openEdit(d)}
                            >
                              <SquarePen className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              size="icon"
                              variant="ghost"
                              className="h-7 w-7 text-muted-foreground hover:text-destructive"
                              title={t("common.delete")}
                              aria-label={t("common.delete")}
                              onClick={() => void handleDelete(d)}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>

            <div className="border-t border-border/60 bg-muted/15 shrink-0">
              <TablePagination
                totalItems={filteredDonations.length}
                page={page}
                pageSize={pageSize}
                autoPageSize={autoPageSize}
                isAutoPageSize={isAutoPageSize}
                onResetAutoPageSize={() => setManualPageSize(null)}
                onPageChange={setPage}
                onPageSizeChange={(next) => setManualPageSize(next)}
              />
            </div>
          </div>
        </div>
      </div>

      {/* RIGHT: Floating Create Donation Pane (Admin only) */}
      {isAdmin && (
        <div className="min-h-0 m-2.5 lg:ml-0 rounded-2xl flex flex-col overflow-hidden surface-side-pane p-4 gap-3">
          <div className="flex items-center gap-2 shrink-0">
            <Plus className="h-4 w-4 text-primary shrink-0" />
            <div className="min-w-0">
              <h3 className="text-xs font-bold truncate">{t("churchAdmin.createMissionTitle")}</h3>
              <p className="text-[11px] text-muted-foreground truncate">
                {t("churchAdmin.missionFormDesc")}
              </p>
            </div>
          </div>

          <form
            onSubmit={handleCreate}
            className="flex-1 min-h-0 flex flex-col overflow-hidden gap-3"
          >
            <div className="flex-1 min-h-0 overflow-y-auto space-y-3 pr-1">
              {/* Editable automatic date */}
              <div className="space-y-1">
                <Label htmlFor="mission-date">{t("churchAdmin.missionDateLabel")}</Label>
                <Input
                  id="mission-date"
                  type="date"
                  value={donationDate}
                  onChange={(e) => setDonationDate(e.target.value)}
                />
              </div>

              {/* Recipient */}
              <div className="space-y-1.5">
                <Label>{t("churchAdmin.missionRecipientTypeLabel")}</Label>
                <div className="grid grid-cols-2 rounded-lg border border-border/70 bg-background/80 p-0.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setRecipientType("person")}
                    className={`py-1 rounded-md font-semibold transition-colors ${
                      recipientType === "person"
                        ? "bg-primary text-primary-foreground"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {t("churchAdmin.missionRecipientPerson")}
                  </button>
                  <button
                    type="button"
                    onClick={() => setRecipientType("ministry")}
                    className={`py-1 rounded-md font-semibold transition-colors ${
                      recipientType === "ministry"
                        ? "bg-primary text-primary-foreground"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {t("churchAdmin.missionRecipientMinistry")}
                  </button>
                </div>

                {recipientType === "person" ? (
                  <Select value={recipientPersonUuid} onValueChange={setRecipientPersonUuid}>
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue placeholder={t("churchAdmin.missionSelectPersonPlaceholder")} />
                    </SelectTrigger>
                    <SelectContent>
                      {sortedRecipientPeople.map((p) => {
                        const isMiss = p.roles.some((r) => r.key === "misionero");
                        return (
                          <SelectItem key={p.uuid} value={p.uuid} className="text-xs">
                            {formatPersonName(p)}
                            {isMiss ? ` · ${t("churchAdmin.badgeMissionary")}` : ""}
                          </SelectItem>
                        );
                      })}
                    </SelectContent>
                  </Select>
                ) : (
                  <Select value={recipientMinistryUuid} onValueChange={setRecipientMinistryUuid}>
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue
                        placeholder={t("churchAdmin.missionSelectMinistryPlaceholder")}
                      />
                    </SelectTrigger>
                    <SelectContent>
                      {sortedRecipientMinistries.map((m) => (
                        <SelectItem key={m.uuid} value={m.uuid} className="text-xs">
                          {m.name}
                          {m.isMissionary ? ` · ${t("churchAdmin.badgeMissionary")}` : ""}
                          {m.scope === "external" ? ` (${t("churchAdmin.badgeExternal")})` : ""}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              </div>

              {/* Donor */}
              <div className="space-y-1.5">
                <Label>{t("churchAdmin.missionDonorLabel")}</Label>
                <div className="grid grid-cols-3 rounded-lg border border-border/70 bg-background/80 p-0.5 text-[10.5px]">
                  {(
                    [
                      { id: "church", label: t("churchAdmin.missionDonorChurch") },
                      { id: "person", label: t("churchAdmin.missionDonorPerson") },
                      { id: "ministry", label: t("churchAdmin.missionDonorMinistry") },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setDonorType(opt.id)}
                      className={`py-1 px-1 rounded-md font-semibold truncate transition-colors ${
                        donorType === opt.id
                          ? "bg-primary text-primary-foreground"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                {donorType === "person" && (
                  <Select value={donorPersonUuid} onValueChange={setDonorPersonUuid}>
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue placeholder={t("churchAdmin.missionSelectPersonPlaceholder")} />
                    </SelectTrigger>
                    <SelectContent>
                      {people
                        .filter((p) => p.active)
                        .map((p) => (
                          <SelectItem key={p.uuid} value={p.uuid} className="text-xs">
                            {formatPersonName(p)}
                          </SelectItem>
                        ))}
                    </SelectContent>
                  </Select>
                )}

                {donorType === "ministry" && (
                  <Select value={donorMinistryUuid} onValueChange={setDonorMinistryUuid}>
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue
                        placeholder={t("churchAdmin.missionSelectMinistryPlaceholder")}
                      />
                    </SelectTrigger>
                    <SelectContent>
                      {ministries
                        .filter((m) => m.active)
                        .map((m) => (
                          <SelectItem key={m.uuid} value={m.uuid} className="text-xs">
                            {m.name}
                          </SelectItem>
                        ))}
                    </SelectContent>
                  </Select>
                )}
              </div>

              {/* Money Section */}
              <div className="rounded-xl bg-background/45 p-2.5 space-y-2.5">
                <label className="flex items-center justify-between gap-2 text-xs cursor-pointer">
                  <span className="font-semibold flex items-center gap-1.5">
                    <Banknote className="h-3.5 w-3.5 text-emerald-500" />
                    {t("churchAdmin.missionIncludesMoneyLabel")}
                  </span>
                  <Switch checked={includesMoney} onCheckedChange={setIncludesMoney} />
                </label>

                {includesMoney && (
                  <div className="space-y-2">
                    <div className="grid grid-cols-[1fr_88px] gap-2">
                      <div className="space-y-1">
                        <span className="text-[10px] text-muted-foreground block">
                          {t("churchAdmin.missionAmountLabel")}
                        </span>
                        <Input
                          type="number"
                          min="0"
                          step="any"
                          value={amountStr}
                          onChange={(e) => setAmountStr(e.target.value)}
                          placeholder="0"
                        />
                      </div>
                      <div className="space-y-1">
                        <span className="text-[10px] text-muted-foreground block">
                          {t("churchAdmin.missionCurrencyLabel")}
                        </span>
                        <Select value={currency} onValueChange={setCurrency}>
                          <SelectTrigger className="h-8 text-xs">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {CURRENCIES.map((c) => (
                              <SelectItem key={c} value={c} className="text-xs">
                                {c}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10.5px] text-muted-foreground">
                        {t("churchAdmin.missionPaymentMethodLabel")}
                      </span>
                      <div className="inline-flex rounded-lg border border-border/70 bg-background/80 p-0.5 text-[10.5px]">
                        <button
                          type="button"
                          onClick={() => setPaymentMethod("transfer")}
                          className={`px-2 py-0.5 rounded-md font-semibold transition-colors ${
                            paymentMethod === "transfer"
                              ? "bg-primary text-primary-foreground"
                              : "text-muted-foreground hover:text-foreground"
                          }`}
                        >
                          {t("churchAdmin.missionPaymentTransfer")}
                        </button>
                        <button
                          type="button"
                          onClick={() => setPaymentMethod("cash")}
                          className={`px-2 py-0.5 rounded-md font-semibold transition-colors ${
                            paymentMethod === "cash"
                              ? "bg-primary text-primary-foreground"
                              : "text-muted-foreground hover:text-foreground"
                          }`}
                        >
                          {t("churchAdmin.missionPaymentCash")}
                        </button>
                      </div>
                    </div>

                    {paymentMethod === "transfer" && (
                      <Input
                        maxLength={100}
                        value={transferReference}
                        onChange={(e) => setTransferReference(e.target.value)}
                        placeholder={t("churchAdmin.missionTransferRefPlaceholder")}
                      />
                    )}
                  </div>
                )}
              </div>

              {/* In-kind / Goods Section */}
              <div className="rounded-xl bg-background/45 p-2.5 space-y-2">
                <span className="text-xs font-semibold flex items-center gap-1.5">
                  <Package className="h-3.5 w-3.5 text-amber-500" />
                  {t("churchAdmin.missionGoodsLabel")}
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {GOODS_CATEGORIES.map((cat) => {
                    const active = goodsCategories.includes(cat);
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setGoodsCategories((prev) => toggleGoods(prev, cat))}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors ${
                          active
                            ? "bg-amber-500/20 text-amber-700 dark:text-amber-300 border-amber-500/40"
                            : "bg-background/70 text-muted-foreground border-border/70 hover:text-foreground"
                        }`}
                      >
                        {goodsLabel(cat)}
                      </button>
                    );
                  })}
                </div>
                {goodsCategories.length > 0 && (
                  <Input
                    maxLength={400}
                    value={goodsDetail}
                    onChange={(e) => setGoodsDetail(e.target.value)}
                    placeholder={t("churchAdmin.missionGoodsDetailPlaceholder")}
                  />
                )}
              </div>

              <Textarea
                rows={2}
                maxLength={500}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={t("churchAdmin.missionNotesPlaceholder")}
              />

              <label className="flex items-center justify-between gap-2 rounded-xl bg-background/45 px-3 py-2 text-xs cursor-pointer">
                <span>{t("churchAdmin.missionSentToggleLabel")}</span>
                <Switch checked={sent} onCheckedChange={setSent} />
              </label>
            </div>

            <Button
              type="submit"
              size="sm"
              className="w-full shrink-0"
              disabled={creating || !canSubmitCreate}
            >
              <Plus className="h-3.5 w-3.5" />
              {creating ? t("common.saving") : t("churchAdmin.createMissionBtn")}
            </Button>
          </form>
        </div>
      )}

      {/* Edit Donation Modal */}
      <Dialog open={Boolean(editing)} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent className="max-w-lg max-h-[88vh] flex flex-col">
          <DialogHeader>
            <DialogTitle>{t("churchAdmin.editMissionTitle")}</DialogTitle>
            <DialogDescription>{t("churchAdmin.missionFormDesc")}</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveEdit} className="flex-1 min-h-0 overflow-y-auto space-y-3 pr-1">
            <div className="space-y-1">
              <Label htmlFor="edit-mission-date">{t("churchAdmin.missionDateLabel")}</Label>
              <Input
                id="edit-mission-date"
                type="date"
                value={editDonationDate}
                onChange={(e) => setEditDonationDate(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label>{t("churchAdmin.missionRecipientTypeLabel")}</Label>
              <div className="grid grid-cols-2 rounded-lg border border-border/70 bg-background/80 p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => setEditRecipientType("person")}
                  className={`py-1 rounded-md font-semibold transition-colors ${
                    editRecipientType === "person"
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {t("churchAdmin.missionRecipientPerson")}
                </button>
                <button
                  type="button"
                  onClick={() => setEditRecipientType("ministry")}
                  className={`py-1 rounded-md font-semibold transition-colors ${
                    editRecipientType === "ministry"
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {t("churchAdmin.missionRecipientMinistry")}
                </button>
              </div>
              {editRecipientType === "person" ? (
                <Select value={editRecipientPersonUuid} onValueChange={setEditRecipientPersonUuid}>
                  <SelectTrigger className="h-8 text-xs">
                    <SelectValue placeholder={t("churchAdmin.missionSelectPersonPlaceholder")} />
                  </SelectTrigger>
                  <SelectContent>
                    {sortedRecipientPeople.map((p) => (
                      <SelectItem key={p.uuid} value={p.uuid} className="text-xs">
                        {formatPersonName(p)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : (
                <Select
                  value={editRecipientMinistryUuid}
                  onValueChange={setEditRecipientMinistryUuid}
                >
                  <SelectTrigger className="h-8 text-xs">
                    <SelectValue placeholder={t("churchAdmin.missionSelectMinistryPlaceholder")} />
                  </SelectTrigger>
                  <SelectContent>
                    {sortedRecipientMinistries.map((m) => (
                      <SelectItem key={m.uuid} value={m.uuid} className="text-xs">
                        {m.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </div>

            <div className="space-y-1.5">
              <Label>{t("churchAdmin.missionDonorLabel")}</Label>
              <div className="grid grid-cols-3 rounded-lg border border-border/70 bg-background/80 p-0.5 text-[10.5px]">
                {(
                  [
                    { id: "church", label: t("churchAdmin.missionDonorChurch") },
                    { id: "person", label: t("churchAdmin.missionDonorPerson") },
                    { id: "ministry", label: t("churchAdmin.missionDonorMinistry") },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setEditDonorType(opt.id)}
                    className={`py-1 px-1 rounded-md font-semibold truncate transition-colors ${
                      editDonorType === opt.id
                        ? "bg-primary text-primary-foreground"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              {editDonorType === "person" && (
                <Select value={editDonorPersonUuid} onValueChange={setEditDonorPersonUuid}>
                  <SelectTrigger className="h-8 text-xs">
                    <SelectValue placeholder={t("churchAdmin.missionSelectPersonPlaceholder")} />
                  </SelectTrigger>
                  <SelectContent>
                    {people
                      .filter((p) => p.active)
                      .map((p) => (
                        <SelectItem key={p.uuid} value={p.uuid} className="text-xs">
                          {formatPersonName(p)}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              )}
              {editDonorType === "ministry" && (
                <Select value={editDonorMinistryUuid} onValueChange={setEditDonorMinistryUuid}>
                  <SelectTrigger className="h-8 text-xs">
                    <SelectValue placeholder={t("churchAdmin.missionSelectMinistryPlaceholder")} />
                  </SelectTrigger>
                  <SelectContent>
                    {ministries
                      .filter((m) => m.active)
                      .map((m) => (
                        <SelectItem key={m.uuid} value={m.uuid} className="text-xs">
                          {m.name}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              )}
            </div>

            <div className="rounded-xl border border-border/70 bg-muted/20 p-3 space-y-2.5">
              <label className="flex items-center justify-between gap-2 text-xs cursor-pointer">
                <span className="font-semibold">{t("churchAdmin.missionIncludesMoneyLabel")}</span>
                <Switch checked={editIncludesMoney} onCheckedChange={setEditIncludesMoney} />
              </label>
              {editIncludesMoney && (
                <div className="grid grid-cols-3 gap-2">
                  <Input
                    type="number"
                    min="0"
                    step="any"
                    value={editAmountStr}
                    onChange={(e) => setEditAmountStr(e.target.value)}
                    placeholder="0"
                  />
                  <Select value={editCurrency} onValueChange={setEditCurrency}>
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {CURRENCIES.map((c) => (
                        <SelectItem key={c} value={c} className="text-xs">
                          {c}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Select
                    value={editPaymentMethod}
                    onValueChange={(v) => setEditPaymentMethod(v as MissionPaymentMethod)}
                  >
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="transfer" className="text-xs">
                        {t("churchAdmin.missionPaymentTransfer")}
                      </SelectItem>
                      <SelectItem value="cash" className="text-xs">
                        {t("churchAdmin.missionPaymentCash")}
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              )}
              {editIncludesMoney && editPaymentMethod === "transfer" && (
                <Input
                  maxLength={100}
                  value={editTransferReference}
                  onChange={(e) => setEditTransferReference(e.target.value)}
                  placeholder={t("churchAdmin.missionTransferRefPlaceholder")}
                />
              )}
            </div>

            <div className="space-y-2">
              <Label>{t("churchAdmin.missionGoodsLabel")}</Label>
              <div className="flex flex-wrap gap-1.5">
                {GOODS_CATEGORIES.map((cat) => {
                  const active = editGoodsCategories.includes(cat);
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setEditGoodsCategories((prev) => toggleGoods(prev, cat))}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors ${
                        active
                          ? "bg-amber-500/20 text-amber-700 dark:text-amber-300 border-amber-500/40"
                          : "bg-background/70 text-muted-foreground border-border/70 hover:text-foreground"
                      }`}
                    >
                      {goodsLabel(cat)}
                    </button>
                  );
                })}
              </div>
              {editGoodsCategories.length > 0 && (
                <Input
                  maxLength={400}
                  value={editGoodsDetail}
                  onChange={(e) => setEditGoodsDetail(e.target.value)}
                  placeholder={t("churchAdmin.missionGoodsDetailPlaceholder")}
                />
              )}
            </div>

            <Textarea
              rows={2}
              maxLength={500}
              value={editNotes}
              onChange={(e) => setEditNotes(e.target.value)}
              placeholder={t("churchAdmin.missionNotesPlaceholder")}
            />

            <label className="flex items-center justify-between gap-2 rounded-lg border border-border/70 px-3 py-2 text-xs cursor-pointer">
              <span>{t("churchAdmin.missionSentToggleLabel")}</span>
              <Switch checked={editSent} onCheckedChange={setEditSent} />
            </label>

            <DialogFooter className="pt-2 border-t border-border/60">
              <Button type="button" variant="outline" size="sm" onClick={() => setEditing(null)}>
                {t("common.cancel")}
              </Button>
              <Button type="submit" size="sm" disabled={savingEdit}>
                <Save className="h-3.5 w-3.5" />
                {savingEdit ? t("common.saving") : t("common.save")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Financial Summary / Totals Modal */}
      <Dialog open={summaryOpen} onOpenChange={setSummaryOpen}>
        <DialogContent className="max-w-3xl w-[92vw] max-h-[86vh] flex flex-col">
          <DialogHeader className="shrink-0">
            <DialogTitle className="flex items-center gap-2">
              <Calculator className="h-4 w-4 text-primary shrink-0" />
              <span>{t("churchAdmin.missionSummaryTitle")}</span>
            </DialogTitle>
            <DialogDescription>{t("churchAdmin.missionSummaryDesc")}</DialogDescription>
          </DialogHeader>

          {/* Modal Filters */}
          <div className="flex items-center gap-2 flex-wrap shrink-0 pb-2 border-b border-border/60">
            <Select value={sumYear} onValueChange={setSumYear}>
              <SelectTrigger className="h-8 w-auto min-w-[120px] text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all" className="text-xs">
                  {t("churchAdmin.filterAllYears")}
                </SelectItem>
                {availableYears.map((y) => (
                  <SelectItem key={y} value={y} className="text-xs">
                    {y}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={sumMonth} onValueChange={setSumMonth}>
              <SelectTrigger className="h-8 w-auto min-w-[130px] text-xs capitalize">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all" className="text-xs">
                  {t("churchAdmin.filterAllMonths")}
                </SelectItem>
                {monthOptions.map((m) => (
                  <SelectItem key={m.value} value={m.value} className="text-xs capitalize">
                    {m.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={sumRecipient} onValueChange={setSumRecipient}>
              <SelectTrigger className="h-8 w-auto min-w-[165px] max-w-[240px] text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all" className="text-xs">
                  {t("churchAdmin.filterAllRecipients")}
                </SelectItem>
                {recipientFilterOptions.map(([key, name]) => (
                  <SelectItem key={key} value={key} className="text-xs">
                    {name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <label className="ml-auto flex items-center gap-2 text-xs cursor-pointer">
              <Switch checked={sumOnlySent} onCheckedChange={setSumOnlySent} />
              <span>{t("churchAdmin.missionOnlySentToggle")}</span>
            </label>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto space-y-4 py-1 pr-1">
            {summaryReportData.currencyTotals.length === 0 ? (
              <div className="py-10 text-center text-xs text-muted-foreground">
                {t("churchAdmin.missionNoMoneyDonations")}
              </div>
            ) : (
              <>
                {/* Grand Totals by Currency */}
                <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 space-y-2">
                  <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                    <span>{t("churchAdmin.missionGrandTotalLabel")}</span>
                    <span className="tabular-nums">
                      {summaryFilteredMoneyDonations.length}{" "}
                      {t("churchAdmin.missionColCount").toLowerCase()}
                    </span>
                  </div>
                  <div className="space-y-2">
                    {summaryReportData.currencyTotals.map((ct) => (
                      <div
                        key={ct.currency}
                        className="flex flex-wrap items-baseline justify-between gap-2"
                      >
                        <div className="text-2xl font-black tabular-nums text-emerald-700 dark:text-emerald-300">
                          {ct.totalFormatted}
                        </div>
                        <div className="flex items-center gap-3 text-[11px] text-muted-foreground tabular-nums">
                          {ct.transferFormatted && (
                            <span>
                              {t("churchAdmin.missionPaymentTransfer")}:{" "}
                              <strong className="text-foreground">{ct.transferFormatted}</strong>
                            </span>
                          )}
                          {ct.cashFormatted && (
                            <span>
                              {t("churchAdmin.missionPaymentCash")}:{" "}
                              <strong className="text-foreground">{ct.cashFormatted}</strong>
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Breakdown by Recipient */}
                <div className="space-y-1.5">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    {t("churchAdmin.missionByRecipientTitle")}
                  </h4>
                  <div className="rounded-xl border border-border/70 overflow-hidden divide-y divide-border/60 text-xs">
                    {summaryReportData.byRecipient.map((row, i) => (
                      <div
                        key={`rec-${i}`}
                        className="px-3.5 py-2.5 flex items-center justify-between gap-3 bg-card/70"
                      >
                        <div className="min-w-0 flex items-center gap-2">
                          <span className="font-semibold truncate">{row.label}</span>
                          {row.sublabel && (
                            <span className="text-[10px] text-muted-foreground shrink-0">
                              · {row.sublabel}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-3 shrink-0 tabular-nums">
                          <span className="text-[11px] text-muted-foreground">{row.count}</span>
                          <span className="font-bold text-emerald-600 dark:text-emerald-400">
                            {row.totalsText}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Breakdown by Month */}
                <div className="space-y-1.5">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    {t("churchAdmin.missionByMonthTitle")}
                  </h4>
                  <div className="rounded-xl border border-border/70 overflow-hidden divide-y divide-border/60 text-xs">
                    {summaryReportData.byMonth.map((row, i) => (
                      <div
                        key={`m-${i}`}
                        className="px-3.5 py-2.5 flex items-center justify-between gap-3 bg-card/70"
                      >
                        <span className="font-semibold">{row.label}</span>
                        <div className="flex items-center gap-3 shrink-0 tabular-nums">
                          <span className="text-[11px] text-muted-foreground">{row.count}</span>
                          <span className="font-bold text-emerald-600 dark:text-emerald-400">
                            {row.totalsText}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Goods / In-kind summary */}
                {summaryGoodsCounts.length > 0 && (
                  <div className="space-y-1.5">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                      {t("churchAdmin.missionGoodsSummaryTitle")}
                    </h4>
                    <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 flex flex-wrap gap-2">
                      {summaryGoodsCounts.map((g) => (
                        <span
                          key={g.category}
                          className="inline-flex items-center gap-1.5 rounded-full bg-background/85 border border-amber-500/30 px-2.5 py-1 text-xs font-semibold text-amber-700 dark:text-amber-300 tabular-nums"
                        >
                          <Package className="h-3 w-3 shrink-0" />
                          <span>{g.label}:</span>
                          <strong>{g.count}</strong>
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>

          <DialogFooter className="shrink-0 pt-2 border-t border-border/60 flex items-center sm:justify-between gap-2">
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 min-w-[124px]"
                disabled={exportingSummary || summaryReportData.currencyTotals.length === 0}
                onClick={handlePrintSummary}
              >
                <Printer className="h-3.5 w-3.5" />
                {t("churchAdmin.printBtn")}
              </Button>
              <Button
                type="button"
                variant="outlinePrimary"
                size="sm"
                className="h-8 min-w-[124px]"
                disabled={exportingSummary || summaryReportData.currencyTotals.length === 0}
                onClick={() => void handleExportSummaryPdf()}
              >
                <FileDown className="h-3.5 w-3.5" />
                {t("churchAdmin.exportPdfBtn")}
              </Button>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8"
              onClick={() => setSummaryOpen(false)}
            >
              {t("common.close")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};
