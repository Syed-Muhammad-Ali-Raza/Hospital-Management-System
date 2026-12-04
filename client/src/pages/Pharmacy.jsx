import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertTriangle, ArrowDownToLine, ArrowUpFromLine, CalendarClock, Check, ChevronRight,
  ClipboardList, Package2, Pencil, Pill, Plus, Search, ShoppingCart, Trash2, Truck, X,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { api, apiError } from '../lib/api';
import { formatCurrency, formatDate, fullName, titleCase, todayInput } from '../lib/format';
import { useAuth } from '../context/AuthContext';
import {
  Badge, Button, ConfirmDialog, Field, Input, Modal, PageHeader, SearchInput,
  Select, StatCard, Tabs, Textarea,
} from '../components/ui';
import { DataTable, Pagination } from '../components/DataTable';

const emptyMedicine = {
  name: '', generic_name: '', category: '', manufacturer: '', batch_no: '', barcode: '', unit: 'tablet',
  purchase_price: 0, selling_price: 0, stock_quantity: 0, reorder_level: 10, expiry_date: '', supplier_id: '',
};
const emptySupplier = { name: '', contact_person: '', phone: '', email: '', address: '', tax_number: '', status: 'active' };

export default function Pharmacy() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [tab, setTab] = useState(() => searchParams.get('tab') || 'prescriptions');
  const [prescriptions, setPrescriptions] = useState([]);
  const [prescriptionPage, setPrescriptionPage] = useState(1);
  const [prescriptionPagination, setPrescriptionPagination] = useState(null);
  const [prescriptionStatus, setPrescriptionStatus] = useState('pending');
  const [medicines, setMedicines] = useState([]);
  const [medicinePage, setMedicinePage] = useState(1);
  const [medicinePagination, setMedicinePagination] = useState(null);
  const [medicineSearch, setMedicineSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [alerts, setAlerts] = useState({ lowStock: [], expiringSoon: [], expired: [], outOfStock: [], categories: [] });
  const [suppliers, setSuppliers] = useState([]);
  const [purchases, setPurchases] = useState([]);
  const [loading, setLoading] = useState(true);
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [dispensing, setDispensing] = useState(null);
  const [medicineModal, setMedicineModal] = useState(null);
  const [medicineForm, setMedicineForm] = useState(emptyMedicine);
  const [stockModal, setStockModal] = useState(null);
  const [stockForm, setStockForm] = useState({ type: 'in', quantity: '', reason: '' });
  const [supplierModal, setSupplierModal] = useState(null);
  const [supplierForm, setSupplierForm] = useState(emptySupplier);
  const [purchaseModal, setPurchaseModal] = useState(false);
  const [purchaseForm, setPurchaseForm] = useState({ supplier_id: '', purchase_date: todayInput(), notes: '', items: [] });
  const [saving, setSaving] = useState(false);
  const [confirm, setConfirm] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const { can } = useAuth();

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(medicineSearch), 300);
    return () => clearTimeout(timer);
  }, [medicineSearch]);

  useEffect(() => { setPrescriptionPage(1); }, [prescriptionStatus]);

  useEffect(() => { setMedicinePage(1); }, [debouncedSearch]);

  useEffect(() => {
    const q = searchParams.get('search');
    const tabQ = searchParams.get('tab');
    if (tabQ) setTab(tabQ);
    if (q) { setMedicineSearch(q); setDebouncedSearch(q); }
    if (q || tabQ) {
      const next = new URLSearchParams(searchParams); next.delete('search'); next.delete('tab'); setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  useEffect(() => {
    api.get('/pharmacy/medicines/alerts').then((response) => setAlerts(response.data.data)).catch(() => {});
    api.get('/pharmacy/suppliers').then((response) => setSuppliers(response.data.data)).catch(() => {});
  }, []);

  useEffect(() => {
    setLoading(true);
    api.get('/prescriptions', { params: { page: prescriptionPage, limit: 12, status: prescriptionStatus } })
      .then((response) => { setPrescriptions(response.data.data); setPrescriptionPagination(response.data.pagination); })
      .catch((error) => toast.error(apiError(error, 'Unable to load prescriptions')))
      .finally(() => setLoading(false));
  }, [prescriptionPage, prescriptionStatus]);

  useEffect(() => {
    api.get('/pharmacy/medicines', { params: { page: medicinePage, limit: 12, search: debouncedSearch } })
      .then((response) => { setMedicines(response.data.data); setMedicinePagination(response.data.pagination); })
      .catch((error) => toast.error(apiError(error, 'Unable to load medicines')));
  }, [medicinePage, debouncedSearch]);

  function loadSuppliers() {
    api.get('/pharmacy/suppliers').then((response) => setSuppliers(response.data.data));
  }

  function loadPurchases() {
    api.get('/pharmacy/purchases').then((response) => setPurchases(response.data.data));
  }

  useEffect(() => { loadPurchases(); }, []);

  function reloadMedicines() {
    api.get('/pharmacy/medicines', { params: { page: medicinePage, limit: 12, search: debouncedSearch } })
      .then((response) => { setMedicines(response.data.data); setMedicinePagination(response.data.pagination); });
    api.get('/pharmacy/medicines/alerts').then((response) => setAlerts(response.data.data));
  }

  async function openDetail(row) {
    setDetailLoading(true);
    setDetail(row);
    try {
      const response = await api.get(`/prescriptions/${row.id}`);
      setDetail(response.data.data);
    } catch (error) {
      toast.error(apiError(error, 'Unable to load prescription'));
      setDetail(null);
    } finally { setDetailLoading(false); }
  }

  async function dispense(row) {
    setDispensing(row.id);
    try {
      const response = await api.post(`/prescriptions/${row.id}/dispense`);
      toast.success(response.data.message);
      setDetail(null);
      setPrescriptions((current) => current.map((item) => item.id === row.id ? { ...item, status: 'dispensed' } : item));
      api.get('/pharmacy/medicines/alerts').then((response) => setAlerts(response.data.data));
      reloadMedicines();
    } catch (error) {
      toast.error(apiError(error, 'Unable to dispense prescription'));
    } finally { setDispensing(null); }
  }

  function openMedicine(medicine) {
    setMedicineModal({ mode: medicine ? 'edit' : 'create', id: medicine?.id });
    setMedicineForm(medicine ? {
      ...emptyMedicine,
      ...Object.fromEntries(Object.keys(emptyMedicine).map((key) => [key, medicine[key] ?? emptyMedicine[key]])),
      expiry_date: medicine.expiry_date ? String(medicine.expiry_date).slice(0, 10) : '',
      supplier_id: medicine.supplier_id ? String(medicine.supplier_id) : '',
    } : emptyMedicine);
  }

  async function saveMedicine(event) {
    event.preventDefault();
    setSaving(true);
    try {
      const payload = {
        ...medicineForm,
        purchase_price: Number(medicineForm.purchase_price) || 0,
        selling_price: Number(medicineForm.selling_price) || 0,
        stock_quantity: Number(medicineForm.stock_quantity) || 0,
        reorder_level: Number(medicineForm.reorder_level) || 0,
        supplier_id: medicineForm.supplier_id ? Number(medicineForm.supplier_id) : null,
        expiry_date: medicineForm.expiry_date || null,
        generic_name: medicineForm.generic_name || null,
        category: medicineForm.category || null,
        manufacturer: medicineForm.manufacturer || null,
        batch_no: medicineForm.batch_no || null,
        barcode: medicineForm.barcode || null,
      };
      if (medicineModal.mode === 'edit') await api.put(`/pharmacy/medicines/${medicineModal.id}`, payload);
      else await api.post('/pharmacy/medicines', payload);
      toast.success(medicineModal.mode === 'edit' ? 'Medicine updated' : 'Medicine added to catalog');
      setMedicineModal(null);
      reloadMedicines();
    } catch (error) { toast.error(apiError(error, 'Unable to save medicine')); } finally { setSaving(false); }
  }

  async function saveStock(event) {
    event.preventDefault();
    setSaving(true);
    try {
      await api.post(`/pharmacy/medicines/${stockModal.id}/stock`, {
        type: stockForm.type,
        quantity: Number(stockForm.quantity),
        reason: stockForm.reason,
      });
      toast.success('Stock movement recorded');
      setStockModal(null);
      setStockForm({ type: 'in', quantity: '', reason: '' });
      reloadMedicines();
    } catch (error) { toast.error(apiError(error, 'Unable to adjust stock')); } finally { setSaving(false); }
  }

  async function saveSupplier(event) {
    event.preventDefault();
    setSaving(true);
    try {
      const payload = { ...supplierForm, contact_person: supplierForm.contact_person || null, phone: supplierForm.phone || null, email: supplierForm.email || null, address: supplierForm.address || null, tax_number: supplierForm.tax_number || null };
      if (supplierModal.mode === 'edit') await api.put(`/pharmacy/suppliers/${supplierModal.id}`, payload);
      else await api.post('/pharmacy/suppliers', payload);
      toast.success(supplierModal.mode === 'edit' ? 'Supplier updated' : 'Supplier added');
      setSupplierModal(null);
      loadSuppliers();
    } catch (error) { toast.error(apiError(error, 'Unable to save supplier')); } finally { setSaving(false); }
  }

  async function savePurchase(event) {
    event.preventDefault();
    const validItems = purchaseForm.items.filter((item) => item.medicine_id && Number(item.quantity) > 0);
    if (!purchaseForm.supplier_id) { toast.error('Select a supplier'); return; }
    if (!validItems.length) { toast.error('Add at least one purchase item'); return; }
    setSaving(true);
    try {
      await api.post('/pharmacy/purchases', {
        supplier_id: Number(purchaseForm.supplier_id),
        purchase_date: purchaseForm.purchase_date,
        notes: purchaseForm.notes || null,
        items: validItems.map((item) => ({
          medicine_id: Number(item.medicine_id),
          quantity: Number(item.quantity),
          unit_price: Number(item.unit_price),
          batch_no: item.batch_no || null,
          expiry_date: item.expiry_date || null,
        })),
      });
      toast.success('Purchase recorded and stock updated');
      setPurchaseModal(false);
      setPurchaseForm({ supplier_id: '', purchase_date: todayInput(), notes: '', items: [] });
      loadPurchases();
      reloadMedicines();
    } catch (error) { toast.error(apiError(error, 'Unable to record purchase')); } finally { setSaving(false); }
  }

  async function confirmDelete() {
    if (!confirm) return;
    setDeleting(true);
    try {
      await api.delete(confirm.url);
      toast.success(`${confirm.label} deactivated`);
      setConfirm(null);
      if (confirm.type === 'supplier') loadSuppliers();
      else reloadMedicines();
    } catch (error) { toast.error(apiError(error, `Unable to deactivate ${confirm.label.toLowerCase()}`)); } finally { setDeleting(false); }
  }

  const purchaseTotal = useMemo(() => purchaseForm.items.reduce((sum, item) => sum + (Number(item.quantity) || 0) * (Number(item.unit_price) || 0), 0), [purchaseForm.items]);

  const prescriptionColumns = [
    { key: 'prescription_no', label: 'Prescription', render: (row) => <span className="mono text-[11px] font-semibold text-slate-500">{row.prescription_no}</span> },
    { key: 'patient', label: 'Patient', render: (row) => <div><p className="font-bold text-slate-800">{row.patient_name}</p><p className="mono text-[10px] text-slate-400">{row.patient_code}</p></div> },
    { key: 'doctor_name', label: 'Prescriber' },
    { key: 'item_count', label: 'Items', render: (row) => <Badge tone="slate">{row.item_count} medicine(s)</Badge> },
    { key: 'total', label: 'Est. value', align: 'right', render: (row) => <span className="font-semibold">{formatCurrency(row.total)}</span> },
    { key: 'created_at', label: 'Issued', render: (row) => <span className="text-xs font-semibold text-slate-600">{formatDate(row.created_at)}</span> },
    { key: 'status', label: 'Status', render: (row) => <Badge status={row.status} dot /> },
    {
      key: 'actions', label: '', align: 'right', render: (row) => (
        <div className="flex items-center justify-end gap-1">
          {row.status === 'pending' && can('pharmacy', 'edit') ? <button type="button" title="Dispense" onClick={() => dispense(row)} disabled={dispensing === row.id} className="rounded-lg p-2 text-slate-400 hover:bg-emerald-50 hover:text-emerald-600 disabled:opacity-40"><Check className="h-4 w-4" /></button> : null}
          <button type="button" title="Open prescription" onClick={() => openDetail(row)} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"><ChevronRight className="h-4 w-4" /></button>
        </div>
      ),
    },
  ];

  const medicineColumns = [
    {
      key: 'name', label: 'Medicine',
      render: (row) => (
        <div className="flex items-center gap-2.5">
          <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${row.stock_status === 'ok' ? 'bg-brand-50 text-brand-700' : row.stock_status === 'expired' || row.stock_status === 'out' ? 'bg-rose-50 text-rose-600' : 'bg-amber-50 text-amber-600'}`}><Pill className="h-4 w-4" /></span>
          <div>
            <p className="font-bold text-slate-800">{row.name}</p>
            <p className="text-[11px] text-slate-400">{row.generic_name || row.category || ' - '} - {row.unit}</p>
          </div>
        </div>
      ),
    },
    { key: 'stock_quantity', label: 'Stock', render: (row) => <div><p className={`text-sm font-extrabold ${row.stock_quantity <= row.reorder_level ? 'text-amber-600' : 'text-slate-800'}`}>{row.stock_quantity} <span className="text-[10px] font-semibold text-slate-400">{row.unit}</span></p><p className="text-[10px] text-slate-400">reorder at {row.reorder_level}</p></div> },
    { key: 'stock_status', label: 'Stock health', render: (row) => <Badge status={row.stock_status}>{row.stock_status === 'ok' ? 'Healthy' : row.stock_status === 'low' ? 'Low stock' : row.stock_status === 'out' ? 'Out of stock' : row.stock_status === 'expired' ? 'Expired' : 'Expiring'}</Badge> },
    { key: 'expiry_date', label: 'Expiry', render: (row) => <span className="text-xs font-semibold text-slate-600">{formatDate(row.expiry_date)}</span> },
    { key: 'selling_price', label: 'Price', align: 'right', render: (row) => <span className="font-semibold">{formatCurrency(row.selling_price)}</span> },
    { key: 'supplier_name', label: 'Supplier', render: (row) => <span className="text-xs text-slate-500">{row.supplier_name || ' - '}</span> },
    {
      key: 'actions', label: '', align: 'right', render: (row) => can('pharmacy', 'edit') ? (
        <div className="flex justify-end gap-1">
          <button type="button" title="Adjust stock" onClick={() => { setStockModal(row); setStockForm({ type: 'in', quantity: '', reason: '' }); }} className="rounded-lg p-2 text-slate-400 hover:bg-sky-50 hover:text-sky-600"><ArrowDownToLine className="h-4 w-4" /></button>
          <button type="button" title="Edit medicine" onClick={() => openMedicine(row)} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"><Pencil className="h-4 w-4" /></button>
          {can('pharmacy', 'delete') ? <button type="button" title="Deactivate" onClick={() => setConfirm({ url: `/pharmacy/medicines/${row.id}`, label: 'Medicine', title: 'Deactivate medicine?', description: row.name, type: 'medicine' })} className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600"><Trash2 className="h-4 w-4" /></button> : null}
        </div>
      ) : null,
    },
  ];

  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow="Pharmacy"
        title="Pharmacy"
        description="Dispense e-prescriptions, monitor stock health and keep purchasing and suppliers in sync."
        actions={(
          <div className="flex flex-wrap gap-2">
            {can('pharmacy', 'create') ? <Button variant="outline" icon={ShoppingCart} onClick={() => { setPurchaseForm({ supplier_id: '', purchase_date: todayInput(), notes: '', items: [] }); setPurchaseModal(true); }}>New purchase</Button> : null}
            {can('pharmacy', 'create') ? <Button variant="dark" icon={Plus} onClick={() => openMedicine(null)}>Add medicine</Button> : null}
          </div>
        )}
      />

      <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Pending prescriptions" value={prescriptions.filter((row) => row.status === 'pending').length} icon={ClipboardList} tone="amber" footer={<span className="text-slate-400">awaiting dispensing</span>} />
        <StatCard label="Low stock" value={alerts.lowStock.length} icon={AlertTriangle} tone="rose" footer={<span className="text-slate-400">at or below reorder level</span>} />
        <StatCard label="Expiring soon" value={alerts.expiringSoon.length} icon={CalendarClock} tone="amber" footer={<span className="text-slate-400">within the next 60 days</span>} />
        <StatCard label="Medicine catalog" value={medicinePagination?.total ?? ' - '} icon={Package2} tone="teal" footer={<span className="text-slate-400">active formulations</span>} />
      </div>

      <div className="mb-4">
        <Tabs
          items={[
            { value: 'prescriptions', label: 'Prescriptions', count: prescriptions.filter((row) => row.status === 'pending').length },
            { value: 'medicines', label: 'Medicine catalog' },
            { value: 'suppliers', label: 'Suppliers', count: suppliers.length },
            { value: 'purchases', label: 'Purchases', count: purchases.length },
          ]}
          value={tab}
          onChange={setTab}
        />
      </div>

      {tab === 'prescriptions' ? (
        <>
          <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-end">
            <Select value={prescriptionStatus} onChange={(event) => setPrescriptionStatus(event.target.value)} className="h-10 w-[165px] text-xs">
              <option value="pending">Pending dispensing</option>
              <option value="dispensed">Dispensed</option>
              <option value="cancelled">Cancelled</option>
              <option value="all">All prescriptions</option>
            </Select>
          </div>
          <DataTable
            columns={prescriptionColumns}
            rows={prescriptions}
            loading={loading}
            footer={<Pagination pagination={prescriptionPagination} page={prescriptionPage} onPage={setPrescriptionPage} />}
            empty={{ title: 'No prescriptions in this queue', description: 'Prescriptions issued during consultations will appear here for dispensing.' }}
          />
        </>
      ) : null}

      {tab === 'medicines' ? (
        <>
          <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <SearchInput value={medicineSearch} onChange={setMedicineSearch} placeholder="Search medicine, generic name or barcode…" className="w-full sm:w-80" />
            <div className="flex gap-2 text-[11px] font-bold">
              <span className="rounded-full bg-rose-50 px-3 py-1.5 text-rose-700">{alerts.outOfStock.length} out of stock</span>
              <span className="rounded-full bg-amber-50 px-3 py-1.5 text-amber-700">{alerts.expiringSoon.length} expiring</span>
            </div>
          </div>
          <DataTable
            columns={medicineColumns}
            rows={medicines}
            loading={loading}
            footer={<Pagination pagination={medicinePagination} page={medicinePage} onPage={setMedicinePage} />}
            empty={{ title: 'No medicines found', description: 'Add medicines to the catalog to start dispensing.', action: can('pharmacy', 'create') ? <Button size="sm" variant="dark" icon={Plus} onClick={() => openMedicine(null)}>Add medicine</Button> : null }}
          />
        </>
      ) : null}

      {tab === 'suppliers' ? (
        <>
          <div className="mb-3 flex justify-end">{can('pharmacy', 'create') ? <Button size="sm" variant="dark" icon={Plus} onClick={() => { setSupplierModal({ mode: 'create' }); setSupplierForm(emptySupplier); }}>Add supplier</Button> : null}</div>
          <DataTable
            rows={suppliers}
            columns={[
              { key: 'name', label: 'Supplier', render: (row) => <div className="flex items-center gap-2.5"><span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-50 text-brand-700"><Truck className="h-4 w-4" /></span><div><p className="font-bold text-slate-800">{row.name}</p><p className="text-[11px] text-slate-400">{row.contact_person || 'No contact person'}</p></div></div> },
              { key: 'phone', label: 'Phone' },
              { key: 'email', label: 'Email' },
              { key: 'tax_number', label: 'Tax no.' },
              { key: 'status', label: 'Status', render: (row) => <Badge status={row.status} /> },
              {
                key: 'actions', label: '', align: 'right', render: (row) => can('pharmacy', 'edit') ? (
                  <div className="flex justify-end gap-1">
                    <button type="button" onClick={() => { setSupplierModal({ mode: 'edit', id: row.id }); setSupplierForm({ name: row.name, contact_person: row.contact_person || '', phone: row.phone || '', email: row.email || '', address: row.address || '', tax_number: row.tax_number || '', status: row.status }); }} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"><Pencil className="h-4 w-4" /></button>
                    {can('pharmacy', 'delete') ? <button type="button" onClick={() => setConfirm({ url: `/pharmacy/suppliers/${row.id}`, label: 'Supplier', title: 'Deactivate supplier?', description: row.name, type: 'supplier' })} className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600"><Trash2 className="h-4 w-4" /></button> : null}
                  </div>
                ) : null,
              },
            ]}
            empty={{ title: 'No suppliers yet', description: 'Add a supplier so medicines can be linked to a source.' }}
          />
        </>
      ) : null}

      {tab === 'purchases' ? (
        <>
          <div className="mb-3 flex justify-end">{can('pharmacy', 'create') ? <Button size="sm" variant="dark" icon={Plus} onClick={() => { setPurchaseForm({ supplier_id: '', purchase_date: todayInput(), notes: '', items: [] }); setPurchaseModal(true); }}>Record purchase</Button> : null}</div>
          <DataTable
            rows={purchases}
            columns={[
              { key: 'purchase_no', label: 'Purchase', render: (row) => <span className="mono text-[11px] font-semibold text-slate-500">{row.purchase_no}</span> },
              { key: 'supplier_name', label: 'Supplier', render: (row) => <span className="font-semibold text-slate-700">{row.supplier_name}</span> },
              { key: 'purchase_date', label: 'Date', render: (row) => <span className="text-xs font-semibold text-slate-600">{formatDate(row.purchase_date)}</span> },
              { key: 'item_count', label: 'Items', render: (row) => <Badge tone="slate">{row.item_count} line(s)</Badge> },
              { key: 'total_amount', label: 'Value', align: 'right', render: (row) => <span className="font-bold">{formatCurrency(row.total_amount)}</span> },
              { key: 'status', label: 'Status', render: (row) => <Badge status={row.status === 'received' ? 'completed' : row.status} /> },
            ]}
            empty={{ title: 'No purchases recorded', description: 'Record a purchase to receive stock and update batch details.' }}
          />
        </>
      ) : null}

      <Modal open={Boolean(detail)} onClose={() => setDetail(null)} title={detail ? `Prescription ${detail.prescription_no}` : 'Prescription'} description={detail ? `${detail.patient_name} - ${detail.patient_code} - ${detail.doctor_name}` : ''} size="lg"
        footer={(
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setDetail(null)}>Close</Button>
            {detail && detail.status === 'pending' && can('pharmacy', 'edit') ? <Button variant="dark" loading={dispensing === detail.id} onClick={() => dispense(detail)} icon={Check}>Dispense</Button> : null}
          </div>
        )}
      >
        {detailLoading ? <p className="py-10 text-center text-sm text-slate-400">Loading prescription…</p> : detail ? (
          <div className="space-y-4">
            <div className="grid gap-2 sm:grid-cols-3">
              <div className="rounded-xl bg-slate-50 px-3 py-2.5"><p className="text-[9px] font-extrabold uppercase tracking-wider text-slate-400">Patient</p><p className="mt-0.5 text-sm font-bold text-slate-800">{detail.patient_name}</p></div>
              <div className="rounded-xl bg-slate-50 px-3 py-2.5"><p className="text-[9px] font-extrabold uppercase tracking-wider text-slate-400">Status</p><div className="mt-1"><Badge status={detail.status} /></div></div>
              <div className="rounded-xl bg-slate-50 px-3 py-2.5"><p className="text-[9px] font-extrabold uppercase tracking-wider text-slate-400">Allergies</p><p className="mt-0.5 truncate text-sm font-bold text-rose-600">{detail.allergies || 'None known'}</p></div>
            </div>
            <div className="overflow-hidden rounded-2xl border border-slate-200">
              <table className="w-full text-sm">
                <thead><tr className="border-b border-slate-100 bg-slate-50/70"><th className="table-head">Medicine</th><th className="table-head">Dosage</th><th className="table-head">Frequency</th><th className="table-head text-right">Days</th><th className="table-head text-right">Qty</th><th className="table-head text-right">Stock</th></tr></thead>
                <tbody>
                  {(detail.items || []).map((item) => (
                    <tr key={item.id} className="border-b border-slate-50 last:border-0">
                      <td className="table-cell font-bold text-slate-800">{item.medicine_name}</td>
                      <td className="table-cell">{item.dosage || ' - '}</td>
                      <td className="table-cell">{item.frequency || ' - '}</td>
                      <td className="table-cell text-right">{item.duration_days}</td>
                      <td className="table-cell text-right font-semibold">{item.quantity}</td>
                      <td className="table-cell text-right"><Badge status={item.stock_quantity >= item.quantity ? 'green' : 'rose'}>{item.stock_quantity}</Badge></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {detail.notes ? <p className="rounded-xl bg-slate-50 p-3 text-xs leading-5 text-slate-600">{detail.notes}</p> : null}
            <p className="text-[11px] text-slate-400">Dispensing will deduct stock and generate a pharmacy invoice automatically.</p>
          </div>
        ) : null}
      </Modal>

      <Modal open={Boolean(medicineModal)} onClose={() => setMedicineModal(null)} title={medicineModal?.mode === 'edit' ? 'Edit medicine' : 'Add medicine'} description="Pricing, stock thresholds and expiry drive pharmacy alerts." size="lg"
        footer={<div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setMedicineModal(null)}>Cancel</Button><Button variant="dark" loading={saving} onClick={saveMedicine}>{medicineModal?.mode === 'edit' ? 'Save changes' : 'Add medicine'}</Button></div>}
      >
        <form onSubmit={saveMedicine} className="grid gap-4 sm:grid-cols-2">
          <Field label="Medicine name" required><Input value={medicineForm.name} onChange={(event) => setMedicineForm((current) => ({ ...current, name: event.target.value }))} placeholder="e.g. Amoxicillin 500mg" required /></Field>
          <Field label="Generic name"><Input value={medicineForm.generic_name} onChange={(event) => setMedicineForm((current) => ({ ...current, generic_name: event.target.value }))} /></Field>
          <Field label="Category"><Input value={medicineForm.category} onChange={(event) => setMedicineForm((current) => ({ ...current, category: event.target.value }))} placeholder="Antibiotic, analgesic…" /></Field>
          <Field label="Manufacturer"><Input value={medicineForm.manufacturer} onChange={(event) => setMedicineForm((current) => ({ ...current, manufacturer: event.target.value }))} /></Field>
          <Field label="Unit"><Select value={medicineForm.unit} onChange={(event) => setMedicineForm((current) => ({ ...current, unit: event.target.value }))}>{['tablet', 'capsule', 'syrup', 'injection', 'cream', 'drops', 'inhaler', 'sachet', 'bottle'].map((unit) => <option key={unit} value={unit}>{titleCase(unit)}</option>)}</Select></Field>
          <Field label="Barcode"><Input value={medicineForm.barcode} onChange={(event) => setMedicineForm((current) => ({ ...current, barcode: event.target.value }))} /></Field>
          <Field label="Batch number"><Input value={medicineForm.batch_no} onChange={(event) => setMedicineForm((current) => ({ ...current, batch_no: event.target.value }))} /></Field>
          <Field label="Expiry date"><Input type="date" value={medicineForm.expiry_date} onChange={(event) => setMedicineForm((current) => ({ ...current, expiry_date: event.target.value }))} /></Field>
          <Field label="Purchase price"><Input type="number" min="0" step="0.01" value={medicineForm.purchase_price} onChange={(event) => setMedicineForm((current) => ({ ...current, purchase_price: event.target.value }))} /></Field>
          <Field label="Selling price"><Input type="number" min="0" step="0.01" value={medicineForm.selling_price} onChange={(event) => setMedicineForm((current) => ({ ...current, selling_price: event.target.value }))} /></Field>
          <Field label="Stock quantity"><Input type="number" min="0" value={medicineForm.stock_quantity} onChange={(event) => setMedicineForm((current) => ({ ...current, stock_quantity: event.target.value }))} /></Field>
          <Field label="Reorder level"><Input type="number" min="0" value={medicineForm.reorder_level} onChange={(event) => setMedicineForm((current) => ({ ...current, reorder_level: event.target.value }))} /></Field>
          <Field label="Supplier" className="sm:col-span-2"><Select value={medicineForm.supplier_id} onChange={(event) => setMedicineForm((current) => ({ ...current, supplier_id: event.target.value }))}><option value="">Unassigned</option>{suppliers.map((supplier) => <option key={supplier.id} value={supplier.id}>{supplier.name}</option>)}</Select></Field>
          <button type="submit" className="hidden" />
        </form>
      </Modal>

      <Modal open={Boolean(stockModal)} onClose={() => setStockModal(null)} title="Adjust stock" description={stockModal ? `${stockModal.name} - ${stockModal.stock_quantity} ${stockModal.unit} on hand` : ''} size="sm"
        footer={<div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setStockModal(null)}>Cancel</Button><Button variant="dark" loading={saving} onClick={saveStock}>Record movement</Button></div>}
      >
        <form onSubmit={saveStock} className="space-y-4">
          <div className="grid grid-cols-3 gap-2">
            {[['in', 'Stock in', ArrowDownToLine], ['out', 'Stock out', ArrowUpFromLine], ['adjustment', 'Set exact', Package2]].map(([value, label, Icon]) => (
              <button key={value} type="button" onClick={() => setStockForm((current) => ({ ...current, type: value }))} className={`rounded-xl border px-2 py-3 text-center text-[11px] font-bold transition ${stockForm.type === value ? 'border-[#0f1a2e] bg-[#0f1a2e] text-white' : 'border-slate-200 bg-white text-slate-500 hover:border-brand-300'}`}>
                <Icon className="mx-auto mb-1 h-4 w-4" />{label}
              </button>
            ))}
          </div>
          <Field label="Quantity" required><Input type="number" min="1" value={stockForm.quantity} onChange={(event) => setStockForm((current) => ({ ...current, quantity: event.target.value }))} required /></Field>
          <Field label="Reason" required><Input value={stockForm.reason} onChange={(event) => setStockForm((current) => ({ ...current, reason: event.target.value }))} placeholder="e.g. Stock count correction" required /></Field>
          <button type="submit" className="hidden" />
        </form>
      </Modal>

      <Modal open={Boolean(supplierModal)} onClose={() => setSupplierModal(null)} title={supplierModal?.mode === 'edit' ? 'Edit supplier' : 'Add supplier'} size="md"
        footer={<div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setSupplierModal(null)}>Cancel</Button><Button variant="dark" loading={saving} onClick={saveSupplier}>{supplierModal?.mode === 'edit' ? 'Save changes' : 'Add supplier'}</Button></div>}
      >
        <form onSubmit={saveSupplier} className="grid gap-4 sm:grid-cols-2">
          <Field label="Supplier name" required className="sm:col-span-2"><Input value={supplierForm.name} onChange={(event) => setSupplierForm((current) => ({ ...current, name: event.target.value }))} required /></Field>
          <Field label="Contact person"><Input value={supplierForm.contact_person} onChange={(event) => setSupplierForm((current) => ({ ...current, contact_person: event.target.value }))} /></Field>
          <Field label="Phone"><Input value={supplierForm.phone} onChange={(event) => setSupplierForm((current) => ({ ...current, phone: event.target.value }))} /></Field>
          <Field label="Email"><Input type="email" value={supplierForm.email} onChange={(event) => setSupplierForm((current) => ({ ...current, email: event.target.value }))} /></Field>
          <Field label="Tax number"><Input value={supplierForm.tax_number} onChange={(event) => setSupplierForm((current) => ({ ...current, tax_number: event.target.value }))} /></Field>
          <Field label="Address" className="sm:col-span-2"><Textarea rows={2} value={supplierForm.address} onChange={(event) => setSupplierForm((current) => ({ ...current, address: event.target.value }))} /></Field>
          <button type="submit" className="hidden" />
        </form>
      </Modal>

      <Modal open={purchaseModal} onClose={() => setPurchaseModal(false)} title="Record a purchase" description="Receiving stock updates inventory and logs a movement." size="xl"
        footer={(
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm font-bold text-slate-600">Total: <span className="text-base font-extrabold text-slate-900">{formatCurrency(purchaseTotal)}</span></p>
            <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setPurchaseModal(false)}>Cancel</Button><Button variant="dark" loading={saving} onClick={savePurchase}>Record purchase</Button></div>
          </div>
        )}
      >
        <form onSubmit={savePurchase} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Supplier" required><Select value={purchaseForm.supplier_id} onChange={(event) => setPurchaseForm((current) => ({ ...current, supplier_id: event.target.value }))}><option value="">Select supplier…</option>{suppliers.map((supplier) => <option key={supplier.id} value={supplier.id}>{supplier.name}</option>)}</Select></Field>
            <Field label="Purchase date" required><Input type="date" value={purchaseForm.purchase_date} onChange={(event) => setPurchaseForm((current) => ({ ...current, purchase_date: event.target.value }))} /></Field>
            <Field label="Notes" className="sm:col-span-2"><Input value={purchaseForm.notes} onChange={(event) => setPurchaseForm((current) => ({ ...current, notes: event.target.value }))} /></Field>
          </div>
          <div>
            <div className="mb-2 flex items-center justify-between"><h3 className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-slate-700">Purchase items</h3><Button size="xs" variant="outline" icon={Plus} onClick={() => setPurchaseForm((current) => ({ ...current, items: [...current.items, { medicine_id: '', quantity: 1, unit_price: 0, batch_no: '', expiry_date: '' }] }))}>Add line</Button></div>
            {purchaseForm.items.length === 0 ? <p className="rounded-xl border border-dashed border-slate-200 py-6 text-center text-xs text-slate-400">Add at least one medicine line.</p> : (
              <div className="space-y-2">
                {purchaseForm.items.map((item, index) => (
                  <div key={index} className="grid gap-2 rounded-xl border border-slate-200 bg-slate-50/40 p-2 sm:grid-cols-12">
                    <div className="sm:col-span-4"><Select value={item.medicine_id} onChange={(event) => setPurchaseForm((current) => ({ ...current, items: current.items.map((entry, entryIndex) => entryIndex === index ? { ...entry, medicine_id: event.target.value } : entry) }))}><option value="">Medicine…</option>{medicines.map((medicine) => <option key={medicine.id} value={medicine.id}>{medicine.name}</option>)}</Select></div>
                    <Input className="sm:col-span-2" type="number" min="1" placeholder="Qty" value={item.quantity} onChange={(event) => setPurchaseForm((current) => ({ ...current, items: current.items.map((entry, entryIndex) => entryIndex === index ? { ...entry, quantity: event.target.value } : entry) }))} />
                    <Input className="sm:col-span-2" type="number" min="0" step="0.01" placeholder="Unit cost" value={item.unit_price} onChange={(event) => setPurchaseForm((current) => ({ ...current, items: current.items.map((entry, entryIndex) => entryIndex === index ? { ...entry, unit_price: event.target.value } : entry) }))} />
                    <Input className="sm:col-span-2" placeholder="Batch" value={item.batch_no} onChange={(event) => setPurchaseForm((current) => ({ ...current, items: current.items.map((entry, entryIndex) => entryIndex === index ? { ...entry, batch_no: event.target.value } : entry) }))} />
                    <button type="button" onClick={() => setPurchaseForm((current) => ({ ...current, items: current.items.filter((_, entryIndex) => entryIndex !== index) }))} className="grid h-10 place-items-center rounded-xl text-slate-400 hover:bg-rose-50 hover:text-rose-600"><X className="h-4 w-4" /></button>
                  </div>
                ))}
              </div>
            )}
          </div>
          <button type="submit" className="hidden" />
        </form>
      </Modal>

      <ConfirmDialog open={Boolean(confirm)} onClose={() => setConfirm(null)} onConfirm={confirmDelete} loading={deleting} title={confirm?.title || 'Deactivate record?'} description={confirm?.description} confirmLabel="Deactivate" />
    </div>
  );
}
