import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle, ArrowDownToLine, ArrowLeftRight, ArrowUpFromLine, Boxes, Package,
  PackageCheck, Pencil, Plus, RefreshCw, Trash2, Truck, Warehouse,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { api, apiError } from '../lib/api';
import { formatCurrency, formatDateTime, titleCase } from '../lib/format';
import { useAuth } from '../context/AuthContext';
import {
  Badge, Button, ConfirmDialog, Field, Input, Modal, PageHeader, SearchInput, Select,
  StatCard, Tabs, Textarea,
} from '../components/ui';
import { DataTable } from '../components/DataTable';

const emptyItem = {
  name: '', category: '', sku: '', unit: 'piece', quantity: 0, reorder_level: 5,
  unit_cost: 0, location: '', vendor_id: '', is_active: true,
};
const emptyVendor = { name: '', contact_person: '', phone: '', email: '', address: '', status: 'active' };

export default function Inventory() {
  const [tab, setTab] = useState('items');
  const [items, setItems] = useState([]);
  const [transactions, setTransactions] = useState([]);
  const [vendors, setVendors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [debounced, setDebounced] = useState('');
  const [category, setCategory] = useState('');
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [itemModal, setItemModal] = useState(null);
  const [itemForm, setItemForm] = useState(emptyItem);
  const [movementModal, setMovementModal] = useState(null);
  const [movementForm, setMovementForm] = useState({ transaction_type: 'in', quantity: '', reason: '' });
  const [vendorModal, setVendorModal] = useState(null);
  const [vendorForm, setVendorForm] = useState(emptyVendor);
  const [saving, setSaving] = useState(false);
  const [confirm, setConfirm] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const { can } = useAuth();

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(search), 300);
    return () => clearTimeout(timer);
  }, [search]);

  function loadItems() {
    setLoading(true);
    api.get('/inventory/items', { params: { search: debounced, category: category || undefined, lowStock: lowStockOnly ? 'true' : undefined } })
      .then((response) => setItems(response.data.data))
      .catch((error) => toast.error(apiError(error, 'Unable to load inventory')))
      .finally(() => setLoading(false));
  }

  function loadTransactions() {
    api.get('/inventory/transactions').then((response) => setTransactions(response.data.data)).catch((error) => toast.error(apiError(error, 'Unable to load stock movements')));
  }

  function loadVendors() {
    api.get('/inventory/vendors').then((response) => setVendors(response.data.data)).catch((error) => toast.error(apiError(error, 'Unable to load vendors')));
  }

  useEffect(() => { loadItems(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [debounced, category, lowStockOnly]);
  useEffect(() => { if (tab === 'transactions') loadTransactions(); if (tab === 'vendors') loadVendors(); }, [tab]);

  const categories = useMemo(() => [...new Set(items.map((item) => item.category).filter(Boolean))].sort(), [items]);

  const stats = useMemo(() => ({
    total: items.length,
    low: items.filter((item) => item.stock_status === 'low').length,
    out: items.filter((item) => item.stock_status === 'out').length,
    value: items.reduce((sum, item) => sum + Number(item.quantity) * Number(item.unit_cost), 0),
  }), [items]);

  function openItem(item) {
    setItemModal({ mode: item ? 'edit' : 'create', id: item?.id });
    setItemForm(item ? {
      ...emptyItem,
      ...Object.fromEntries(Object.keys(emptyItem).map((key) => [key, item[key] ?? emptyItem[key]])),
      vendor_id: item.vendor_id ? String(item.vendor_id) : '',
    } : emptyItem);
  }

  async function saveItem(event) {
    event.preventDefault();
    setSaving(true);
    try {
      const payload = {
        ...itemForm,
        quantity: Number(itemForm.quantity) || 0,
        reorder_level: Number(itemForm.reorder_level) || 0,
        unit_cost: Number(itemForm.unit_cost) || 0,
        vendor_id: itemForm.vendor_id ? Number(itemForm.vendor_id) : null,
        category: itemForm.category || null,
        sku: itemForm.sku || null,
        location: itemForm.location || null,
      };
      if (itemModal.mode === 'edit') {
        delete payload.quantity;
        await api.put(`/inventory/items/${itemModal.id}`, payload);
      } else {
        await api.post('/inventory/items', payload);
      }
      toast.success(itemModal.mode === 'edit' ? 'Item updated' : 'Inventory item created');
      setItemModal(null);
      loadItems();
      if (tab === 'vendors') loadVendors();
    } catch (error) {
      toast.error(apiError(error, 'Unable to save item'));
    } finally {
      setSaving(false);
    }
  }

  async function saveMovement(event) {
    event.preventDefault();
    if (!movementModal) return;
    setSaving(true);
    try {
      const response = await api.post('/inventory/transactions', {
        item_id: movementModal.id,
        transaction_type: movementForm.transaction_type,
        quantity: Number(movementForm.quantity),
        reason: movementForm.reason,
      });
      toast.success(`Stock updated - new balance ${response.data.data.new_quantity} ${movementModal.unit}`);
      setMovementModal(null);
      setMovementForm({ transaction_type: 'in', quantity: '', reason: '' });
      loadItems();
      if (tab === 'transactions') loadTransactions();
    } catch (error) {
      toast.error(apiError(error, 'Unable to record stock movement'));
    } finally {
      setSaving(false);
    }
  }

  function openVendor(vendor) {
    setVendorModal({ mode: vendor ? 'edit' : 'create', id: vendor?.id });
    setVendorForm(vendor ? {
      name: vendor.name || '', contact_person: vendor.contact_person || '', phone: vendor.phone || '',
      email: vendor.email || '', address: vendor.address || '', status: vendor.status || 'active',
    } : emptyVendor);
  }

  async function saveVendor(event) {
    event.preventDefault();
    setSaving(true);
    try {
      const payload = { ...vendorForm, contact_person: vendorForm.contact_person || null, phone: vendorForm.phone || null, email: vendorForm.email || null, address: vendorForm.address || null };
      if (vendorModal.mode === 'edit') await api.put(`/inventory/vendors/${vendorModal.id}`, payload);
      else await api.post('/inventory/vendors', payload);
      toast.success(vendorModal.mode === 'edit' ? 'Vendor updated' : 'Vendor added');
      setVendorModal(null);
      loadVendors();
      loadItems();
    } catch (error) {
      toast.error(apiError(error, 'Unable to save vendor'));
    } finally {
      setSaving(false);
    }
  }

  async function confirmDelete() {
    if (!confirm) return;
    setDeleting(true);
    try {
      await api.delete(confirm.url);
      toast.success(confirm.message);
      setConfirm(null);
      if (confirm.type === 'item') loadItems();
      else loadVendors();
    } catch (error) {
      toast.error(apiError(error, 'Unable to complete action'));
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow="Supply chain"
        title="Inventory"
        description="Track medical supplies, consumables and equipment with stock movements, reorder alerts and vendor records."
        actions={(
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" icon={RefreshCw} onClick={() => { loadItems(); if (tab === 'transactions') loadTransactions(); if (tab === 'vendors') loadVendors(); }}>Refresh</Button>
            {can('inventory', 'create') ? <Button variant="dark" icon={Plus} onClick={() => openItem(null)}>Add item</Button> : null}
          </div>
        )}
      />

      <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Tracked items" value={stats.total} icon={Boxes} tone="teal" footer={<span className="text-slate-400">in the current view</span>} />
        <StatCard label="Low stock" value={stats.low} icon={AlertTriangle} tone="amber" footer={<span className="text-slate-400">at or below reorder level</span>} />
        <StatCard label="Out of stock" value={stats.out} icon={Package} tone="rose" footer={<span className="text-slate-400">needs replenishment</span>} />
        <StatCard label="Stock value" value={formatCurrency(stats.value)} icon={Warehouse} tone="teal" footer={<span className="text-slate-400">at current unit cost</span>} />
      </div>

      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <Tabs
          items={[
            { value: 'items', label: 'Stock items', count: items.length },
            { value: 'transactions', label: 'Movements', count: transactions.length },
            { value: 'vendors', label: 'Vendors', count: vendors.length },
          ]}
          value={tab}
          onChange={setTab}
        />
        <div className="flex flex-wrap items-center gap-2">
          {tab === 'items' ? (
            <>
              <SearchInput value={search} onChange={setSearch} placeholder="Search item or SKU…" className="w-full sm:w-64" />
              <Select value={category} onChange={(event) => setCategory(event.target.value)} className="h-10 w-[150px] text-xs">
                <option value="">All categories</option>
                {categories.map((value) => <option key={value} value={value}>{value}</option>)}
              </Select>
              <label className="inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-slate-600">
                <input type="checkbox" checked={lowStockOnly} onChange={(event) => setLowStockOnly(event.target.checked)} className="h-3.5 w-3.5 rounded border-slate-300 text-brand-600" /> Low stock only
              </label>
            </>
          ) : null}
          {tab === 'transactions' ? <Button size="sm" variant="outline" icon={RefreshCw} onClick={loadTransactions}>Refresh log</Button> : null}
          {tab === 'vendors' ? <Button size="sm" variant="dark" icon={Plus} onClick={() => openVendor(null)}>Add vendor</Button> : null}
        </div>
      </div>

      {tab === 'items' ? (
        <DataTable
          rows={items}
          loading={loading}
          columns={[
            {
              key: 'name', label: 'Item',
              render: (row) => (
                <div className="flex items-center gap-2.5">
                  <span className={`grid h-9 w-9 place-items-center rounded-xl ${row.stock_status === 'ok' ? 'bg-brand-50 text-brand-700' : row.stock_status === 'low' ? 'bg-amber-50 text-amber-600' : 'bg-rose-50 text-rose-600'}`}><Package className="h-4 w-4" /></span>
                  <div>
                    <p className="font-bold text-slate-800">{row.name}</p>
                    <p className="mono text-[10px] text-slate-400">{row.sku || 'no SKU'} - {row.category || 'Uncategorised'}</p>
                  </div>
                </div>
              ),
            },
            { key: 'quantity', label: 'On hand', render: (row) => <div><p className={`text-sm font-extrabold ${row.stock_status === 'ok' ? 'text-slate-800' : 'text-rose-600'}`}>{row.quantity} <span className="text-[10px] font-semibold text-slate-400">{row.unit}</span></p><p className="text-[10px] text-slate-400">reorder at {row.reorder_level}</p></div> },
            { key: 'stock_status', label: 'Health', render: (row) => <Badge status={row.stock_status}>{row.stock_status === 'ok' ? 'Healthy' : 'Needs attention'}</Badge> },
            { key: 'unit_cost', label: 'Unit cost', align: 'right', render: (row) => <span className="font-semibold">{formatCurrency(row.unit_cost)}</span> },
            { key: 'location', label: 'Location', render: (row) => <span className="text-xs text-slate-500">{row.location || ' - '}</span> },
            { key: 'vendor_name', label: 'Vendor', render: (row) => <span className="text-xs text-slate-500">{row.vendor_name || ' - '}</span> },
            {
              key: 'actions', label: '', align: 'right', render: (row) => can('inventory', 'edit') ? (
                <div className="flex justify-end gap-1">
                  <button type="button" title="Record movement" onClick={() => { setMovementModal(row); setMovementForm({ transaction_type: 'in', quantity: '', reason: '' }); }} className="rounded-lg p-2 text-slate-400 hover:bg-sky-50 hover:text-sky-600"><ArrowLeftRight className="h-4 w-4" /></button>
                  <button type="button" title="Edit item" onClick={() => openItem(row)} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"><Pencil className="h-4 w-4" /></button>
                  {can('inventory', 'delete') ? <button type="button" title="Deactivate" onClick={() => setConfirm({ url: `/inventory/items/${row.id}`, message: 'Item deactivated', type: 'item', title: 'Deactivate this item?', description: row.name })} className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600"><Trash2 className="h-4 w-4" /></button> : null}
                </div>
              ) : null,
            },
          ]}
          empty={{ title: 'No inventory items', description: 'Add an item to start tracking stock levels and movements.', action: can('inventory', 'create') ? <Button size="sm" variant="dark" icon={Plus} onClick={() => openItem(null)}>Add item</Button> : null }}
        />
      ) : null}

      {tab === 'transactions' ? (
        <DataTable
          rows={transactions}
          columns={[
            { key: 'created_at', label: 'Timestamp', render: (row) => <span className="text-xs font-semibold text-slate-600">{formatDateTime(row.created_at)}</span> },
            { key: 'item_name', label: 'Item', render: (row) => <div><p className="font-bold text-slate-800">{row.item_name}</p><p className="text-[10px] text-slate-400">{row.unit}</p></div> },
            { key: 'transaction_type', label: 'Type', render: (row) => <Badge tone={row.transaction_type === 'in' ? 'green' : row.transaction_type === 'out' ? 'rose' : 'violet'}>{titleCase(row.transaction_type)}</Badge> },
            { key: 'quantity', label: 'Quantity', align: 'right', render: (row) => <span className={`font-extrabold ${row.transaction_type === 'out' ? 'text-rose-600' : row.transaction_type === 'in' ? 'text-emerald-600' : 'text-slate-700'}`}>{row.transaction_type === 'out' ? '−' : row.transaction_type === 'in' ? '+' : ''}{row.quantity}</span> },
            { key: 'reason', label: 'Reason', render: (row) => <span className="block max-w-[260px] truncate text-xs text-slate-500">{row.reason || ' - '}</span> },
            { key: 'performed_by_name', label: 'Recorded by', render: (row) => <span className="text-xs text-slate-500">{row.performed_by_name || ' - '}</span> },
          ]}
          empty={{ title: 'No stock movements', description: 'Stock in, stock out and adjustments will be logged here.' }}
        />
      ) : null}

      {tab === 'vendors' ? (
        <DataTable
          rows={vendors}
          columns={[
            { key: 'name', label: 'Vendor', render: (row) => <div className="flex items-center gap-2.5"><span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-50 text-brand-700"><Truck className="h-4 w-4" /></span><div><p className="font-bold text-slate-800">{row.name}</p><p className="text-[11px] text-slate-400">{row.contact_person || 'No contact person'}</p></div></div> },
            { key: 'phone', label: 'Phone', render: (row) => <span className="text-xs font-semibold text-slate-600">{row.phone || ' - '}</span> },
            { key: 'email', label: 'Email', render: (row) => <span className="text-xs text-slate-500">{row.email || ' - '}</span> },
            { key: 'item_count', label: 'Supplied items', render: (row) => <Badge tone="slate">{row.item_count} item(s)</Badge> },
            { key: 'status', label: 'Status', render: (row) => <Badge status={row.status} dot /> },
            {
              key: 'actions', label: '', align: 'right', render: (row) => can('inventory', 'edit') ? (
                <div className="flex justify-end gap-1">
                  <button type="button" onClick={() => openVendor(row)} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"><Pencil className="h-4 w-4" /></button>
                  {can('inventory', 'delete') && row.status === 'active' ? <button type="button" onClick={() => setConfirm({ url: `/inventory/vendors/${row.id}`, message: 'Vendor deactivated', type: 'vendor', title: 'Deactivate this vendor?', description: row.name })} className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600"><Trash2 className="h-4 w-4" /></button> : null}
                </div>
              ) : null,
            },
          ]}
          empty={{ title: 'No vendors recorded', description: 'Add a vendor so stock items can be linked to a supplier.', action: can('inventory', 'create') ? <Button size="sm" variant="dark" icon={Plus} onClick={() => openVendor(null)}>Add vendor</Button> : null }}
        />
      ) : null}

      <Modal
        open={Boolean(itemModal)}
        onClose={() => setItemModal(null)}
        title={itemModal?.mode === 'edit' ? 'Edit inventory item' : 'Add inventory item'}
        description="Initial stock is recorded as a stock-in movement automatically."
        size="lg"
        footer={<div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setItemModal(null)}>Cancel</Button><Button variant="dark" loading={saving} onClick={saveItem}>{itemModal?.mode === 'edit' ? 'Save changes' : 'Add item'}</Button></div>}
      >
        <form onSubmit={saveItem} className="grid gap-4 sm:grid-cols-2">
          <Field label="Item name" required className="sm:col-span-2"><Input value={itemForm.name} onChange={(event) => setItemForm((current) => ({ ...current, name: event.target.value }))} placeholder="e.g. Surgical gloves (medium)" required /></Field>
          <Field label="Category"><Input value={itemForm.category} onChange={(event) => setItemForm((current) => ({ ...current, category: event.target.value }))} placeholder="Consumables, equipment…" /></Field>
          <Field label="SKU"><Input value={itemForm.sku} onChange={(event) => setItemForm((current) => ({ ...current, sku: event.target.value }))} /></Field>
          <Field label="Unit"><Input value={itemForm.unit} onChange={(event) => setItemForm((current) => ({ ...current, unit: event.target.value }))} placeholder="piece, box, pack…" /></Field>
          <Field label="Location"><Input value={itemForm.location} onChange={(event) => setItemForm((current) => ({ ...current, location: event.target.value }))} placeholder="Store room, ward…" /></Field>
          {itemModal?.mode !== 'edit' ? <Field label="Opening quantity"><Input type="number" min="0" value={itemForm.quantity} onChange={(event) => setItemForm((current) => ({ ...current, quantity: event.target.value }))} /></Field> : null}
          <Field label="Reorder level"><Input type="number" min="0" value={itemForm.reorder_level} onChange={(event) => setItemForm((current) => ({ ...current, reorder_level: event.target.value }))} /></Field>
          <Field label="Unit cost"><Input type="number" min="0" step="0.01" value={itemForm.unit_cost} onChange={(event) => setItemForm((current) => ({ ...current, unit_cost: event.target.value }))} /></Field>
          <Field label="Vendor">
            <Select value={itemForm.vendor_id} onChange={(event) => setItemForm((current) => ({ ...current, vendor_id: event.target.value }))}>
              <option value="">Unassigned</option>
              {vendors.map((vendor) => <option key={vendor.id} value={vendor.id}>{vendor.name}</option>)}
            </Select>
          </Field>
          <label className="flex items-center gap-2 text-sm font-semibold text-slate-600 sm:col-span-2"><input type="checkbox" checked={itemForm.is_active} onChange={(event) => setItemForm((current) => ({ ...current, is_active: event.target.checked }))} className="h-4 w-4 rounded border-slate-300 text-brand-600" /> Item is active</label>
          <button type="submit" className="hidden" />
        </form>
      </Modal>

      <Modal
        open={Boolean(movementModal)}
        onClose={() => setMovementModal(null)}
        title="Record stock movement"
        description={movementModal ? `${movementModal.name} - ${movementModal.quantity} ${movementModal.unit} on hand` : ''}
        size="sm"
        footer={<div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setMovementModal(null)}>Cancel</Button><Button variant="dark" loading={saving} onClick={saveMovement}>Record movement</Button></div>}
      >
        <form onSubmit={saveMovement} className="space-y-4">
          <div className="grid grid-cols-3 gap-2">
            {[['in', 'Stock in', ArrowDownToLine], ['out', 'Stock out', ArrowUpFromLine], ['adjustment', 'Set exact', PackageCheck]].map(([value, label, Icon]) => (
              <button key={value} type="button" onClick={() => setMovementForm((current) => ({ ...current, transaction_type: value }))} className={`rounded-xl border px-2 py-3 text-center text-[11px] font-bold transition ${movementForm.transaction_type === value ? 'border-[#0f1a2e] bg-[#0f1a2e] text-white' : 'border-slate-200 bg-white text-slate-500 hover:border-brand-300'}`}>
                <Icon className="mx-auto mb-1 h-4 w-4" />{label}
              </button>
            ))}
          </div>
          <Field label={movementForm.transaction_type === 'adjustment' ? 'New exact quantity' : 'Quantity'} required>
            <Input type="number" min="1" value={movementForm.quantity} onChange={(event) => setMovementForm((current) => ({ ...current, quantity: event.target.value }))} required />
          </Field>
          <Field label="Reason" required>
            <Textarea rows={2} value={movementForm.reason} onChange={(event) => setMovementForm((current) => ({ ...current, reason: event.target.value }))} placeholder="e.g. Issued to ICU, stock count correction…" required />
          </Field>
          <button type="submit" className="hidden" />
        </form>
      </Modal>

      <Modal
        open={Boolean(vendorModal)}
        onClose={() => setVendorModal(null)}
        title={vendorModal?.mode === 'edit' ? 'Edit vendor' : 'Add vendor'}
        size="md"
        footer={<div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setVendorModal(null)}>Cancel</Button><Button variant="dark" loading={saving} onClick={saveVendor}>{vendorModal?.mode === 'edit' ? 'Save changes' : 'Add vendor'}</Button></div>}
      >
        <form onSubmit={saveVendor} className="grid gap-4 sm:grid-cols-2">
          <Field label="Vendor name" required className="sm:col-span-2"><Input value={vendorForm.name} onChange={(event) => setVendorForm((current) => ({ ...current, name: event.target.value }))} required /></Field>
          <Field label="Contact person"><Input value={vendorForm.contact_person} onChange={(event) => setVendorForm((current) => ({ ...current, contact_person: event.target.value }))} /></Field>
          <Field label="Phone"><Input value={vendorForm.phone} onChange={(event) => setVendorForm((current) => ({ ...current, phone: event.target.value }))} /></Field>
          <Field label="Email"><Input type="email" value={vendorForm.email} onChange={(event) => setVendorForm((current) => ({ ...current, email: event.target.value }))} /></Field>
          <Field label="Status">
            <Select value={vendorForm.status} onChange={(event) => setVendorForm((current) => ({ ...current, status: event.target.value }))}>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </Select>
          </Field>
          <Field label="Address" className="sm:col-span-2"><Textarea rows={2} value={vendorForm.address} onChange={(event) => setVendorForm((current) => ({ ...current, address: event.target.value }))} /></Field>
          <button type="submit" className="hidden" />
        </form>
      </Modal>

      <ConfirmDialog open={Boolean(confirm)} onClose={() => setConfirm(null)} onConfirm={confirmDelete} loading={deleting} title={confirm?.title || 'Confirm action'} description={confirm?.description} confirmLabel="Deactivate" />
    </div>
  );
}
