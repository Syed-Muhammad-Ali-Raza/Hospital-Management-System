import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BedDouble, Building2, DoorOpen, Layers, Pencil, Plus, RefreshCw, Trash2, UserRound, Wind,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { api, apiError } from '../lib/api';
import { WARD_TYPES } from '../lib/constants';
import { formatCurrency, titleCase } from '../lib/format';
import { useAuth } from '../context/AuthContext';
import {
  Badge, Button, ConfirmDialog, Field, Input, Modal, PageHeader, Select, StatCard, Tabs, Textarea,
} from '../components/ui';
import { DataTable } from '../components/DataTable';

const emptyWard = { name: '', ward_type: 'general', floor: '', capacity: 0, phone: '', description: '', is_active: true };
const emptyRoom = { ward_id: '', room_number: '', room_type: 'standard', daily_rate: 0, status: 'active' };
const emptyBed = { room_id: '', bed_number: '', bed_type: 'standard', status: 'available', daily_rate: 0, notes: '' };

export default function Beds() {
  const [tab, setTab] = useState('board');
  const [wards, setWards] = useState([]);
  const [rooms, setRooms] = useState([]);
  const [beds, setBeds] = useState([]);
  const [availability, setAvailability] = useState(null);
  const [loading, setLoading] = useState(true);
  const [wardFilter, setWardFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [wardModal, setWardModal] = useState(null);
  const [wardForm, setWardForm] = useState(emptyWard);
  const [roomModal, setRoomModal] = useState(null);
  const [roomForm, setRoomForm] = useState(emptyRoom);
  const [bedModal, setBedModal] = useState(null);
  const [bedForm, setBedForm] = useState(emptyBed);
  const [saving, setSaving] = useState(false);
  const [confirm, setConfirm] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const { can } = useAuth();

  function load() {
    setLoading(true);
    Promise.all([
      api.get('/wards'),
      api.get('/rooms'),
      api.get('/beds'),
      api.get('/beds/availability'),
    ]).then(([wardResponse, roomResponse, bedResponse, availabilityResponse]) => {
      setWards(wardResponse.data.data);
      setRooms(roomResponse.data.data);
      setBeds(bedResponse.data.data);
      setAvailability(availabilityResponse.data.data);
    }).catch((error) => toast.error(apiError(error, 'Unable to load bed management')))
      .finally(() => setLoading(false));
  }

  useEffect(() => { load(); }, []);

  const filteredBeds = useMemo(() => beds.filter((bed) => {
    if (wardFilter && String(bed.ward_id) !== String(wardFilter)) return false;
    if (statusFilter !== 'all' && bed.status !== statusFilter) return false;
    return true;
  }), [beds, wardFilter, statusFilter]);

  const groupedBeds = useMemo(() => {
    const map = new Map();
    filteredBeds.forEach((bed) => {
      const key = bed.ward_name || 'Unassigned';
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(bed);
    });
    return [...map.entries()];
  }, [filteredBeds]);

  const filteredRooms = useMemo(() => rooms.filter((room) => !wardFilter || String(room.ward_id) === String(wardFilter)), [rooms, wardFilter]);

  function openWard(ward) {
    setWardModal({ mode: ward ? 'edit' : 'create', id: ward?.id });
    setWardForm(ward ? { ...emptyWard, ...pick(ward, emptyWard), is_active: ward.is_active } : emptyWard);
  }

  function openRoom(room) {
    setRoomModal({ mode: room ? 'edit' : 'create', id: room?.id });
    setRoomForm(room ? { ...emptyRoom, ...pick(room, emptyRoom), ward_id: String(room.ward_id) } : { ...emptyRoom, ward_id: wardFilter || (wards[0] ? String(wards[0].id) : '') });
  }

  function openBed(bed) {
    setBedModal({ mode: bed ? 'edit' : 'create', id: bed?.id });
    setBedForm(bed ? {
      ...emptyBed, ...pick(bed, emptyBed), room_id: String(bed.room_id), daily_rate: bed.daily_rate, notes: bed.notes || '',
    } : { ...emptyBed, room_id: rooms[0] ? String(rooms[0].id) : '' });
  }

  async function saveWard(event) {
    event.preventDefault();
    setSaving(true);
    try {
      const payload = { ...wardForm, capacity: Number(wardForm.capacity) || 0, floor: wardForm.floor || null, phone: wardForm.phone || null, description: wardForm.description || null };
      if (wardModal.mode === 'edit') await api.put(`/wards/${wardModal.id}`, payload);
      else await api.post('/wards', payload);
      toast.success(wardModal.mode === 'edit' ? 'Ward updated' : 'Ward created');
      setWardModal(null);
      load();
    } catch (error) { toast.error(apiError(error, 'Unable to save ward')); } finally { setSaving(false); }
  }

  async function saveRoom(event) {
    event.preventDefault();
    setSaving(true);
    try {
      const payload = { ...roomForm, ward_id: Number(roomForm.ward_id), daily_rate: Number(roomForm.daily_rate) || 0 };
      if (roomModal.mode === 'edit') await api.put(`/rooms/${roomModal.id}`, payload);
      else await api.post('/rooms', payload);
      toast.success(roomModal.mode === 'edit' ? 'Room updated' : 'Room created');
      setRoomModal(null);
      load();
    } catch (error) { toast.error(apiError(error, 'Unable to save room')); } finally { setSaving(false); }
  }

  async function saveBed(event) {
    event.preventDefault();
    setSaving(true);
    try {
      const payload = { ...bedForm, room_id: Number(bedForm.room_id), daily_rate: Number(bedForm.daily_rate) || 0, notes: bedForm.notes || null };
      if (bedModal.mode === 'edit') await api.put(`/beds/${bedModal.id}`, payload);
      else await api.post('/beds', payload);
      toast.success(bedModal.mode === 'edit' ? 'Bed updated' : 'Bed created');
      setBedModal(null);
      load();
    } catch (error) { toast.error(apiError(error, 'Unable to save bed')); } finally { setSaving(false); }
  }

  async function confirmDelete() {
    if (!confirm) return;
    setDeleting(true);
    try {
      await api.delete(confirm.url);
      toast.success(`${confirm.label} removed`);
      setConfirm(null);
      load();
    } catch (error) { toast.error(apiError(error, `Unable to remove ${confirm.label.toLowerCase()}`)); } finally { setDeleting(false); }
  }

  const totals = availability?.totals || { total: 0, available: 0, occupied: 0, maintenance: 0, reserved: 0 };

  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow="Capacity management"
        title="Beds & wards"
        description="A live bed board across every ward, with room rates and accommodation status for safer admissions."
        actions={(
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" icon={RefreshCw} onClick={load}>Refresh board</Button>
            {can('beds', 'create') ? <Button variant="dark" icon={Plus} onClick={() => openWard(null)}>New ward</Button> : null}
          </div>
        )}
      />

      <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total beds" value={totals.total} icon={BedDouble} tone="teal" footer={<span className="text-slate-400">across active wards</span>} />
        <StatCard label="Available" value={totals.available} icon={DoorOpen} tone="teal" footer={<span className="text-slate-400">ready for admission</span>} />
        <StatCard label="Occupied" value={totals.occupied} icon={UserRound} tone="rose" footer={<span className="text-slate-400">active inpatients</span>} />
        <StatCard label="Out of service" value={totals.maintenance + totals.reserved} icon={Wind} tone="amber" footer={<span className="text-slate-400">{totals.maintenance} maintenance - {totals.reserved} reserved</span>} />
      </div>

      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <Tabs
          items={[
            { value: 'board', label: 'Bed board', count: beds.length },
            { value: 'wards', label: 'Wards', count: wards.length },
            { value: 'rooms', label: 'Rooms', count: rooms.length },
            { value: 'beds', label: 'Bed register', count: beds.length },
          ]}
          value={tab}
          onChange={setTab}
        />
        <div className="flex flex-wrap items-center gap-2">
          <Select value={wardFilter} onChange={(event) => setWardFilter(event.target.value)} className="h-10 w-[175px] text-xs">
            <option value="">All wards</option>
            {wards.map((ward) => <option key={ward.id} value={ward.id}>{ward.name}</option>)}
          </Select>
          {tab === 'board' || tab === 'beds' ? (
            <Select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} className="h-10 w-[150px] text-xs">
              <option value="all">All bed states</option>
              <option value="available">Available</option>
              <option value="occupied">Occupied</option>
              <option value="maintenance">Maintenance</option>
              <option value="reserved">Reserved</option>
            </Select>
          ) : null}
          {can('beds', 'create') && tab === 'rooms' ? <Button size="sm" variant="dark" icon={Plus} onClick={() => openRoom(null)}>Add room</Button> : null}
          {can('beds', 'create') && tab === 'beds' ? <Button size="sm" variant="dark" icon={Plus} onClick={() => openBed(null)}>Add bed</Button> : null}
        </div>
      </div>

      {tab === 'board' ? (
        loading ? <div className="panel p-14 text-center text-sm text-slate-400">Loading bed board…</div> : (
          <div className="space-y-5">
            {groupedBeds.length === 0 ? <div className="panel p-14 text-center text-sm text-slate-400">No beds match these filters.</div> : groupedBeds.map(([wardName, wardBeds]) => {
              const ward = wards.find((item) => item.name === wardName);
              const occupied = wardBeds.filter((bed) => bed.status === 'occupied').length;
              return (
                <div key={wardName} className="panel overflow-hidden">
                  <div className="flex flex-col gap-2 border-b border-slate-100 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-center gap-3">
                      <span className="grid h-9 w-9 place-items-center rounded-xl bg-[#0f1a2e] text-blue-300"><Building2 className="h-4 w-4" /></span>
                      <div>
                        <h3 className="text-sm font-extrabold text-slate-900">{wardName}</h3>
                        <p className="text-[11px] text-slate-400">{titleCase(ward?.ward_type)} - Floor {ward?.floor || ' - '} - {wardBeds.length} beds</p>
                      </div>
                    </div>
                    <div className="flex gap-2 text-[10px] font-extrabold">
                      <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-emerald-700">{wardBeds.filter((bed) => bed.status === 'available').length} free</span>
                      <span className="rounded-full bg-rose-50 px-2.5 py-1 text-rose-700">{occupied} occupied</span>
                      <span className="rounded-full bg-amber-50 px-2.5 py-1 text-amber-700">{wardBeds.filter((bed) => bed.status === 'maintenance').length} down</span>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5 p-4 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6">
                    {wardBeds.map((bed) => (
                      <button
                        key={bed.id}
                        type="button"
                        onClick={() => can('beds', 'edit') ? openBed(bed) : null}
                        className={`group rounded-2xl border p-3 text-left transition ${
                          bed.status === 'available' ? 'border-emerald-200 bg-emerald-50/40 hover:border-emerald-300' :
                          bed.status === 'occupied' ? 'border-rose-200 bg-rose-50/40 hover:border-rose-300' :
                          bed.status === 'reserved' ? 'border-violet-200 bg-violet-50/40 hover:border-violet-300' :
                          'border-amber-200 bg-amber-50/40 hover:border-amber-300'
                        }`}
                      >
                        <div className="flex items-start justify-between">
                          <div>
                            <p className="text-[9px] font-extrabold uppercase tracking-wider text-slate-400">{bed.room_number} - {bed.bed_type}</p>
                            <p className="mt-0.5 text-sm font-extrabold text-slate-800">Bed {bed.bed_number}</p>
                          </div>
                          <Badge status={bed.status} className="!px-1.5 !py-0.5 !text-[9px]" />
                        </div>
                        <p className="mt-2 truncate text-[11px] font-semibold text-slate-500">
                          {bed.status === 'occupied' ? bed.patient_name || 'Occupied' : bed.status === 'available' ? `Rate ${formatCurrency(bed.daily_rate)}` : titleCase(bed.status)}
                        </p>
                        {bed.status === 'occupied' && bed.patient_code ? <p className="mono mt-0.5 text-[9px] text-slate-400">{bed.patient_code}</p> : null}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : null}

      {tab === 'wards' ? (
        <DataTable
          loading={loading}
          rows={wards}
          columns={[
            { key: 'name', label: 'Ward', render: (row) => <div className="flex items-center gap-2.5"><span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-50 text-brand-700"><Layers className="h-4 w-4" /></span><div><p className="font-bold text-slate-800">{row.name}</p><p className="text-[11px] text-slate-400">{titleCase(row.ward_type)} - Floor {row.floor || ' - '}</p></div></div> },
            { key: 'room_count', label: 'Rooms', render: (row) => <span className="font-semibold">{row.room_count}</span> },
            { key: 'bed_count', label: 'Beds', render: (row) => <span className="font-semibold">{row.bed_count}</span> },
            { key: 'availability', label: 'Availability', render: (row) => <div className="flex items-center gap-2"><div className="h-1.5 w-24 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-emerald-500" style={{ width: `${row.bed_count ? (row.available_beds / row.bed_count) * 100 : 0}%` }} /></div><span className="text-[11px] font-bold text-slate-500">{row.available_beds}/{row.bed_count}</span></div> },
            { key: 'phone', label: 'Contact' },
            { key: 'is_active', label: 'Status', render: (row) => <Badge status={row.is_active ? 'active' : 'inactive'} /> },
            {
              key: 'actions', label: '', align: 'right', render: (row) => can('beds', 'edit') ? (
                <div className="flex justify-end gap-1">
                  <button type="button" onClick={() => openWard(row)} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"><Pencil className="h-4 w-4" /></button>
                  <button type="button" onClick={() => setConfirm({ url: `/wards/${row.id}`, label: 'Ward', title: 'Remove ward?', description: row.name })} className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600"><Trash2 className="h-4 w-4" /></button>
                </div>
              ) : null,
            },
          ]}
          empty={{ title: 'No wards configured', description: 'Create a ward to begin adding rooms and beds.' }}
        />
      ) : null}

      {tab === 'rooms' ? (
        <DataTable
          loading={loading}
          rows={filteredRooms}
          columns={[
            { key: 'room_number', label: 'Room', render: (row) => <div><p className="font-bold text-slate-800">Room {row.room_number}</p><p className="text-[11px] text-slate-400">{row.ward_name}</p></div> },
            { key: 'room_type', label: 'Type', render: (row) => <Badge tone="slate">{titleCase(row.room_type)}</Badge> },
            { key: 'daily_rate', label: 'Daily rate', align: 'right', render: (row) => <span className="font-semibold">{formatCurrency(row.daily_rate)}</span> },
            { key: 'bed_count', label: 'Beds', render: (row) => <span className="text-xs font-semibold text-slate-600">{row.available_beds} free / {row.bed_count} total</span> },
            { key: 'status', label: 'Room status', render: (row) => <Badge status={row.status === 'active' ? 'active' : row.status === 'maintenance' ? 'maintenance' : 'inactive'} /> },
            {
              key: 'actions', label: '', align: 'right', render: (row) => can('beds', 'edit') ? (
                <div className="flex justify-end gap-1">
                  <button type="button" onClick={() => openRoom(row)} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"><Pencil className="h-4 w-4" /></button>
                  <button type="button" onClick={() => setConfirm({ url: `/rooms/${row.id}`, label: 'Room', title: 'Remove room?', description: `Room ${row.room_number}` })} className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600"><Trash2 className="h-4 w-4" /></button>
                </div>
              ) : null,
            },
          ]}
          empty={{ title: 'No rooms in this view', description: 'Add a room to a ward to start assigning beds.' }}
        />
      ) : null}

      {tab === 'beds' ? (
        <DataTable
          loading={loading}
          rows={filteredBeds}
          columns={[
            { key: 'bed_number', label: 'Bed', render: (row) => <div><p className="font-bold text-slate-800">Bed {row.bed_number}</p><p className="text-[11px] text-slate-400">{row.ward_name} - Room {row.room_number}</p></div> },
            { key: 'bed_type', label: 'Type', render: (row) => <Badge tone="slate">{titleCase(row.bed_type)}</Badge> },
            { key: 'daily_rate', label: 'Daily rate', align: 'right', render: (row) => <span className="font-semibold">{formatCurrency(row.daily_rate)}</span> },
            { key: 'patient_name', label: 'Patient', render: (row) => row.patient_name ? <div><p className="font-semibold text-slate-700">{row.patient_name}</p><p className="mono text-[10px] text-slate-400">{row.patient_code}</p></div> : <span className="text-slate-300"> - </span> },
            { key: 'status', label: 'Status', render: (row) => <Badge status={row.status} dot /> },
            {
              key: 'actions', label: '', align: 'right', render: (row) => can('beds', 'edit') ? (
                <div className="flex justify-end gap-1">
                  <button type="button" onClick={() => openBed(row)} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"><Pencil className="h-4 w-4" /></button>
                  <button type="button" onClick={() => setConfirm({ url: `/beds/${row.id}`, label: 'Bed', title: 'Remove bed?', description: `${row.ward_name} - Room ${row.room_number} - Bed ${row.bed_number}` })} className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600"><Trash2 className="h-4 w-4" /></button>
                </div>
              ) : null,
            },
          ]}
          empty={{ title: 'No beds in this view', description: 'Add beds to rooms to make them available for admission.' }}
        />
      ) : null}

      <Modal open={Boolean(wardModal)} onClose={() => setWardModal(null)} title={wardModal?.mode === 'edit' ? 'Edit ward' : 'Create ward'} size="md" footer={<div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setWardModal(null)}>Cancel</Button><Button variant="dark" loading={saving} onClick={saveWard}>{wardModal?.mode === 'edit' ? 'Save changes' : 'Create ward'}</Button></div>}>
        <form onSubmit={saveWard} className="grid gap-4 sm:grid-cols-2">
          <Field label="Ward name" required className="sm:col-span-2"><Input value={wardForm.name} onChange={(event) => setWardForm((current) => ({ ...current, name: event.target.value }))} placeholder="e.g. Sunrise Medical Ward" required /></Field>
          <Field label="Ward type"><Select value={wardForm.ward_type} onChange={(event) => setWardForm((current) => ({ ...current, ward_type: event.target.value }))}>{WARD_TYPES.map((type) => <option key={type} value={type}>{titleCase(type)}</option>)}</Select></Field>
          <Field label="Floor"><Input value={wardForm.floor} onChange={(event) => setWardForm((current) => ({ ...current, floor: event.target.value }))} placeholder="e.g. 2nd floor" /></Field>
          <Field label="Capacity"><Input type="number" min="0" value={wardForm.capacity} onChange={(event) => setWardForm((current) => ({ ...current, capacity: event.target.value }))} /></Field>
          <Field label="Ward phone"><Input value={wardForm.phone} onChange={(event) => setWardForm((current) => ({ ...current, phone: event.target.value }))} /></Field>
          <Field label="Description" className="sm:col-span-2"><Textarea rows={3} value={wardForm.description} onChange={(event) => setWardForm((current) => ({ ...current, description: event.target.value }))} /></Field>
          <label className="flex items-center gap-2 text-sm font-semibold text-slate-600 sm:col-span-2"><input type="checkbox" checked={wardForm.is_active} onChange={(event) => setWardForm((current) => ({ ...current, is_active: event.target.checked }))} className="h-4 w-4 rounded border-slate-300 text-brand-600" /> Ward is active and accepting patients</label>
          <button type="submit" className="hidden" />
        </form>
      </Modal>

      <Modal open={Boolean(roomModal)} onClose={() => setRoomModal(null)} title={roomModal?.mode === 'edit' ? 'Edit room' : 'Create room'} size="md" footer={<div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setRoomModal(null)}>Cancel</Button><Button variant="dark" loading={saving} onClick={saveRoom}>{roomModal?.mode === 'edit' ? 'Save changes' : 'Create room'}</Button></div>}>
        <form onSubmit={saveRoom} className="grid gap-4 sm:grid-cols-2">
          <Field label="Ward" required><Select value={roomForm.ward_id} onChange={(event) => setRoomForm((current) => ({ ...current, ward_id: event.target.value }))}><option value="">Select ward…</option>{wards.map((ward) => <option key={ward.id} value={ward.id}>{ward.name}</option>)}</Select></Field>
          <Field label="Room number" required><Input value={roomForm.room_number} onChange={(event) => setRoomForm((current) => ({ ...current, room_number: event.target.value }))} placeholder="e.g. 201" required /></Field>
          <Field label="Room type"><Select value={roomForm.room_type} onChange={(event) => setRoomForm((current) => ({ ...current, room_type: event.target.value }))}>{['standard', 'private', 'semi_private', 'isolation', 'operation'].map((type) => <option key={type} value={type}>{titleCase(type)}</option>)}</Select></Field>
          <Field label="Daily rate"><Input type="number" min="0" step="0.01" value={roomForm.daily_rate} onChange={(event) => setRoomForm((current) => ({ ...current, daily_rate: event.target.value }))} /></Field>
          <Field label="Status"><Select value={roomForm.status} onChange={(event) => setRoomForm((current) => ({ ...current, status: event.target.value }))}>{['active', 'maintenance', 'inactive'].map((status) => <option key={status} value={status}>{titleCase(status)}</option>)}</Select></Field>
          <button type="submit" className="hidden" />
        </form>
      </Modal>

      <Modal open={Boolean(bedModal)} onClose={() => setBedModal(null)} title={bedModal?.mode === 'edit' ? 'Edit bed' : 'Add bed'} size="md" footer={<div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setBedModal(null)}>Cancel</Button><Button variant="dark" loading={saving} onClick={saveBed}>{bedModal?.mode === 'edit' ? 'Save changes' : 'Add bed'}</Button></div>}>
        <form onSubmit={saveBed} className="grid gap-4 sm:grid-cols-2">
          <Field label="Room" required className="sm:col-span-2"><Select value={bedForm.room_id} onChange={(event) => setBedForm((current) => ({ ...current, room_id: event.target.value }))}><option value="">Select room…</option>{rooms.map((room) => <option key={room.id} value={room.id}>{room.ward_name} - Room {room.room_number}</option>)}</Select></Field>
          <Field label="Bed number" required><Input value={bedForm.bed_number} onChange={(event) => setBedForm((current) => ({ ...current, bed_number: event.target.value }))} placeholder="e.g. A" required /></Field>
          <Field label="Bed type"><Input value={bedForm.bed_type} onChange={(event) => setBedForm((current) => ({ ...current, bed_type: event.target.value }))} placeholder="standard, electric, crib…" /></Field>
          <Field label="Daily rate"><Input type="number" min="0" step="0.01" value={bedForm.daily_rate} onChange={(event) => setBedForm((current) => ({ ...current, daily_rate: event.target.value }))} /></Field>
          <Field label="Status"><Select value={bedForm.status} onChange={(event) => setBedForm((current) => ({ ...current, status: event.target.value }))}>{['available', 'occupied', 'maintenance', 'reserved'].map((status) => <option key={status} value={status}>{titleCase(status)}</option>)}</Select></Field>
          <Field label="Notes" className="sm:col-span-2"><Textarea rows={2} value={bedForm.notes} onChange={(event) => setBedForm((current) => ({ ...current, notes: event.target.value }))} /></Field>
          <button type="submit" className="hidden" />
        </form>
      </Modal>

      <ConfirmDialog open={Boolean(confirm)} onClose={() => setConfirm(null)} onConfirm={confirmDelete} loading={deleting} title={confirm?.title || 'Remove record?'} description={confirm?.description} confirmLabel={`Remove ${confirm?.label?.toLowerCase() || 'record'}`} />
    </div>
  );
}

function pick(source, shape) {
  return Object.fromEntries(Object.keys(shape).filter((key) => source[key] !== undefined && source[key] !== null).map((key) => [key, source[key]]));
}
