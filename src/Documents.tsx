import { useEffect, useState, type FormEvent } from 'react'
import { ArrowLeft, ArrowRight, Camera, ChevronRight, FileImage, FileText, ImagePlus, Plus, ScanLine, Trash2 } from 'lucide-react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { medicationSample, sampleImage } from './demo'
import { documentTypes, emptyDraft, formatDay, formatTime, instant, type AppointmentDraft, type Circle, type DocumentDraft, type DocumentType, type MedicationDraft } from './model'
import { EmptyState, ExplanationCard, Notice, PageTitle } from './ui'
import { useWorkspace } from './workspace'

export function Documents({ circle }: { circle: Circle }) {
  const { demo } = useWorkspace()
  return <>
    <PageTitle title="Documents">Care photos, confirmed details and explanations for {circle.elder.name}.</PageTitle>
    {circle.documents.length > 0
      ? <ul className="list-stack resource-grid">{circle.documents.map((document) => <li key={document.id}>
        <Link className="document-row" to={`/documents/${document.id}`}>
          <span className="item-icon"><FileText size={21} aria-hidden="true" /></span>
          <span className="grow min-w-0"><strong>{documentTypes[document.type]}</strong>
            <span>{document.medications[0]?.name ?? document.appointments[0]?.title ?? 'Saved document'}</span>
            <span>{formatDay(document.savedOn, { day: 'numeric', month: 'short', year: 'numeric' })}</span>
          </span>
          <ChevronRight size={20} aria-hidden="true" />
        </Link>
      </li>)}</ul>
      : <EmptyState title="No documents yet">{demo
        ? 'Add a sample photo to try the review and save flow.'
        : 'Add a photo to start your first document review.'}</EmptyState>}
  </>
}

export function DocumentDetail({ circle }: { circle: Circle }) {
  const { id } = useParams()
  const document = circle.documents.find((item) => item.id === id)
  return <>
    <Link className="back-link text-button" to="/documents"><ArrowLeft size={18} aria-hidden="true" /> Documents</Link>
    {!document ? <PageTitle title="Document unavailable">Choose a document from this care circle.</PageTitle> : <>
      <PageTitle title={documentTypes[document.type]}>Confirmed {formatDay(document.savedOn, { day: 'numeric', month: 'long', year: 'numeric' })}</PageTitle>
      <div className="document-layout">
        {(document.source || document.storagePath) && <div className="document-source">
          {document.source && <img className="source-preview" src={sampleImage} alt="Synthetic medication label showing the medication name, one tablet and 8 PM." />}
          {document.storagePath && <StoredPhoto key={document.id} circleId={circle.id} path={document.storagePath} />}
        </div>}
        <div>
          {document.explanation && <ExplanationCard explanation={document.explanation} />}
          {document.medications.length > 0 && <section className="saved-details"><h2>Medications</h2>
            {document.medications.map((medication) => <article key={medication.id}><h3>{medication.name}</h3>
              <p>{medication.dose} · {medication.times.map(formatTime).join(', ')}</p>
              {medication.instructions && <p>{medication.instructions}</p>}
            </article>)}</section>}
          {document.appointments.length > 0 && <section className="saved-details"><h2>Appointments</h2>
            {document.appointments.map((appointment) => <article key={appointment.id}><h3>{appointment.title}</h3>
              <p>{formatDay(appointment.date, { day: 'numeric', month: 'long', year: 'numeric' })} · {formatTime(appointment.time)}</p>
              {appointment.location && <p>{appointment.location}</p>}
              {appointment.notes && <p>{appointment.notes}</p>}
            </article>)}</section>}
        </div>
      </div>
    </>}
  </>
}

function StoredPhoto({ circleId, path }: { circleId: string; path: string }) {
  const { documentUrl } = useWorkspace()
  const [photo, setPhoto] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    if (!documentUrl) return
    let cancelled = false
    void documentUrl(circleId, path).then((url) => {
      if (!cancelled) setPhoto(url)
    }).catch(() => {
      if (!cancelled) setError('The original photo could not be opened.')
    })
    return () => { cancelled = true }
  }, [circleId, path, documentUrl])

  if (error) return <Notice>{error}</Notice>
  if (!photo) return <p role="status">Loading original photo…</p>
  if (/\.hei[cf]$/i.test(path)) return <a className="button secondary" href={photo} referrerPolicy="no-referrer" target="_blank" rel="noreferrer">Open original photo</a>
  return <img className="source-preview" src={photo} alt="Original care document" referrerPolicy="no-referrer" onError={() => setError('The original photo could not be displayed.')} />
}

const imageTypes = ['image/jpeg', 'image/png', 'image/heic', 'image/heif']
const accepts = '.jpg,.jpeg,.png,.heic,.heif,image/jpeg,image/png,image/heic,image/heif'

function validateFile(file: File) {
  if (!imageTypes.includes(file.type) && !(file.type === '' && /\.(jpe?g|png|hei[cf])$/i.test(file.name))) return 'Choose a JPG, PNG or HEIC image.'
  if (file.size === 0 || file.size > 10_000_000) return 'Choose an image between 1 byte and 10 MB.'
  return ''
}

export function AddDocument({ circle }: { circle: Circle }) {
  const { demo, confirmDocument, processPhoto } = useWorkspace()
  const [draft, setDraft] = useState<DocumentDraft | null>(null)
  const [pickedFile, setPickedFile] = useState<File | null>(null)
  const [preview, setPreview] = useState('')
  const [previewFailed, setPreviewFailed] = useState(false)
  const [processing, setProcessing] = useState(false)
  const [error, setError] = useState('')
  const navigate = useNavigate()

  useEffect(() => () => {
    if (preview.startsWith('blob:')) URL.revokeObjectURL(preview)
  }, [preview])

  useEffect(() => {
    if (!processing || !demo) return
    const timer = window.setTimeout(() => {
      setDraft(medicationSample(circle.elder.language))
      setProcessing(false)
    }, 500)
    return () => window.clearTimeout(timer)
  }, [demo, processing, circle.elder.language])

  function useSample() {
    setError('')
    setPreview(sampleImage)
    setPreviewFailed(false)
    setProcessing(true)
  }

  function choosePhoto(file?: File) {
    if (!file) return
    const issue = validateFile(file)
    setError(issue)
    if (issue) return
    setPreview(URL.createObjectURL(file))
    setPreviewFailed(false)
    if (demo) setDraft(emptyDraft())
    else setPickedFile(file)
  }

  async function extract() {
    if (!processPhoto || !pickedFile || processing) return
    const next = emptyDraft()
    setProcessing(true)
    setError('')
    setPickedFile(null)
    try {
      setDraft(await processPhoto(circle.id, next, pickedFile))
    } catch {
      setError('The photo could not be uploaded. You can enter the details manually.')
      setDraft(next)
    } finally {
      setProcessing(false)
    }
  }

  if (processing) return <>
    <PageTitle title={demo ? 'Preparing the sample' : 'Reading your document'}>{demo
      ? 'Loading the synthetic label and its example explanation.'
      : 'Care Circle will open a review so you can check the details against the photo.'}</PageTitle>
    <div className="processing" role="status"><ScanLine aria-hidden="true" /> Preparing review…</div>
  </>

  if (draft) return <>
    <button type="button" className="back-link text-button" onClick={() => { setDraft(null); setPreview(''); setPreviewFailed(false) }}><ArrowLeft size={18} aria-hidden="true" /> Choose another source</button>
    <PageTitle title="Review document">Compare each detail with the source before adding it to the schedule.</PageTitle>
    {demo && !draft.source && <Notice>Enter the details from your synthetic document. Photo extraction is unavailable in this preview.</Notice>}
    {!demo && error && <Notice error>{error}</Notice>}
    {!demo && draft.registered && draft.confidence === 'manual' && <Notice>Extraction was unavailable. Enter the details manually from the original document.</Notice>}
    {!demo && draft.confidence === 'low' && <Notice>Some details may be incomplete. Check every field against the original and enter missing details manually.</Notice>}
    {previewFailed && <Notice>This browser can’t display this photo. Open it in your photo app to enter the details, or choose a JPG or PNG.</Notice>}
    <div className="document-layout">
      {preview && !previewFailed && <div className="document-source">
        <img className="source-preview" src={preview} alt={draft.source ? 'Synthetic label with a single 8 PM dose.' : 'Selected document photo'} onError={() => setPreviewFailed(true)} />
      </div>}
      <ReviewForm draft={draft} setDraft={setDraft} onConfirm={async (reviewed) => {
        await confirmDocument(circle.id, reviewed)
        navigate('/today', { state: { notice: 'Document confirmed and schedule updated.' } })
      }} />
    </div>
  </>

  if (pickedFile) return <>
    <button type="button" className="back-link text-button" onClick={() => { setPickedFile(null); setPreview(''); setPreviewFailed(false) }}><ArrowLeft size={18} aria-hidden="true" /> Choose another photo</button>
    <PageTitle title="Check the photo">Make sure the writing is readable and the whole document is visible.</PageTitle>
    {previewFailed ? <Notice>This browser can’t display this photo. You can open it in your photo app to check the details.</Notice>
      : <img className="source-preview" src={preview} alt="Selected care document" onError={() => setPreviewFailed(true)} />}
    <Notice>Reading the photo uploads it to this circle’s private storage and sends it to OpenAI to extract and explain its contents.</Notice>
    <button type="button" className="button primary w-full" onClick={() => void extract()}><ScanLine size={19} aria-hidden="true" /> Read document</button>
    <button type="button" className="text-button manual-link" onClick={() => { setPickedFile(null); setDraft(emptyDraft()) }}>Enter details manually <ChevronRight size={18} aria-hidden="true" /></button>
  </>

  return <>
    <Link className="back-link text-button" to="/documents"><ArrowLeft size={18} aria-hidden="true" /> Documents</Link>
    <PageTitle title="Add a document">Choose a medication label, hospital letter or appointment slip.</PageTitle>
    <section className="upload-panel" aria-labelledby="upload-heading">
      <span className="item-icon big-icon"><ImagePlus size={26} aria-hidden="true" /></span>
      <h2 id="upload-heading">Add a photo</h2>
      <p>JPG, PNG or HEIC, up to 10 MB.</p>
      <div className="upload-actions">
        <label className="button primary file-button"><Camera size={19} aria-hidden="true" /> Take photo
          <input type="file" accept={accepts} capture="environment" onChange={(event) => { choosePhoto(event.target.files?.[0]); event.target.value = '' }} />
        </label>
        <label className="button secondary file-button"><FileImage size={19} aria-hidden="true" /> Choose photo
          <input type="file" accept={accepts} onChange={(event) => { choosePhoto(event.target.files?.[0]); event.target.value = '' }} />
        </label>
      </div>
    </section>
    {error && <Notice error>{error}</Notice>}
    <div className="list-stack upload-alternatives">
      {demo && <button className="document-row" type="button" onClick={useSample}>
        <span className="item-icon"><ScanLine size={21} aria-hidden="true" /></span>
        <span className="grow min-w-0"><strong>Try a sample label</strong><span>Review a prefilled extraction and translation.</span></span>
        <ArrowRight size={19} aria-hidden="true" />
      </button>}
      <button type="button" className="text-button manual-link" onClick={() => setDraft(emptyDraft())}>Enter details manually <ChevronRight size={18} aria-hidden="true" /></button>
    </div>
    {demo && <Notice>Use synthetic documents only. Photos stay in this tab during review. With live processing, Care Circle will send the selected photo to OpenAI to extract and explain its contents.</Notice>}
  </>
}

function ReviewForm({ draft, setDraft, onConfirm }: {
  draft: DocumentDraft
  setDraft: (draft: DocumentDraft) => void
  onConfirm: (draft: DocumentDraft) => Promise<void>
}) {
  const [checked, setChecked] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [scheduleEdited, setScheduleEdited] = useState(false)

  function edit(values: Partial<DocumentDraft>) {
    setDraft({ ...draft, ...values })
    setChecked(false)
    setScheduleEdited(true)
    setError('')
  }

  function updateMedication(id: string, values: Partial<MedicationDraft>) {
    edit({ medications: draft.medications.map((medication) => medication.id === id ? { ...medication, ...values } : medication) })
  }

  function updateAppointment(id: string, values: Partial<AppointmentDraft>) {
    edit({ appointments: draft.appointments.map((appointment) => appointment.id === id ? { ...appointment, ...values } : appointment) })
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (busy || !checked) return
    const medications = draft.medications.map((medication) => ({
      ...medication, name: medication.name.trim(), dose: medication.dose.trim(),
      instructions: medication.instructions.trim(), times: [...new Set(medication.times)].sort(),
    }))
    const appointments = draft.appointments.map((appointment) => ({
      ...appointment, title: appointment.title.trim(),
      location: appointment.location.trim(), notes: appointment.notes.trim(),
    }))
    if (medications.some((item) => !item.name || !item.dose || item.times.some((time) => !time))
      || appointments.some((item) => !item.title || !Number.isFinite(instant(item.date, item.time).getTime()))) {
      setError('Enter a name, dose and time for each medication, and a title, date and time for each appointment.')
      return
    }
    setBusy(true)
    try {
      await onConfirm({ ...draft, medications, appointments })
    } catch {
      setError('The document could not be saved. Try confirming again.')
      setBusy(false)
    }
  }

  return <form className="review-form" onSubmit={submit}>
    <label>Document type
      <select value={draft.type} onChange={(event) => { setDraft({ ...draft, type: event.target.value as DocumentType }); setChecked(false) }}>
        {Object.entries(documentTypes).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select>
    </label>
    {draft.explanation && <>
      <ExplanationCard explanation={draft.explanation} />
      {scheduleEdited && <Notice>The explanation describes the source label. Review any schedule edits before sharing it.</Notice>}
    </>}
    <section className="review-section">
      <h2>Medications</h2>
      {draft.medications.map((medication, index) => <fieldset key={medication.id}>
        <legend>Medication {index + 1}</legend>
        <label>Name<input required maxLength={100} value={medication.name} onChange={(event) => updateMedication(medication.id, { name: event.target.value })} /></label>
        <label>Dose as written<input required maxLength={120} value={medication.dose} onChange={(event) => updateMedication(medication.id, { dose: event.target.value })} /></label>
        <label>Instructions (optional)<input maxLength={240} value={medication.instructions} onChange={(event) => updateMedication(medication.id, { instructions: event.target.value })} /></label>
        <div className="field-stack">
          {medication.times.map((time, timeIndex) => <div className="time-input-row" key={timeIndex}>
            <label>Daily time {timeIndex + 1}<input type="time" required value={time} onChange={(event) => updateMedication(medication.id, {
              times: medication.times.map((item, index) => index === timeIndex ? event.target.value : item),
            })} /></label>
            {medication.times.length > 1 && <button className="icon-button" type="button" aria-label={`Remove daily time ${timeIndex + 1}`} onClick={() => updateMedication(medication.id, {
              times: medication.times.filter((_, index) => index !== timeIndex),
            })}><Trash2 size={18} aria-hidden="true" /></button>}
          </div>)}
          <button className="text-button" type="button" onClick={() => updateMedication(medication.id, { times: [...medication.times, ''] })}><Plus size={17} aria-hidden="true" /> Add a time</button>
        </div>
        <button className="text-button remove-button" type="button" onClick={() => edit({ medications: draft.medications.filter(({ id }) => id !== medication.id) })}>Remove medication</button>
      </fieldset>)}
      <button className="button secondary" type="button" onClick={() => edit({ medications: [...draft.medications, {
        id: crypto.randomUUID(), name: '', dose: '', times: [''], instructions: '',
      }] })}><Plus size={18} aria-hidden="true" /> Add medication</button>
    </section>
    <section className="review-section">
      <h2>Appointments</h2>
      {draft.appointments.map((appointment, index) => <fieldset key={appointment.id}>
        <legend>Appointment {index + 1}</legend>
        <label>Title<input required maxLength={100} value={appointment.title} onChange={(event) => updateAppointment(appointment.id, { title: event.target.value })} /></label>
        <label>Date<input type="date" min="1900-01-01" max="9999-12-31" required value={appointment.date} onChange={(event) => updateAppointment(appointment.id, { date: event.target.value })} /></label>
        <label>Time (Singapore)<input type="time" required value={appointment.time} onChange={(event) => updateAppointment(appointment.id, { time: event.target.value })} /></label>
        <label>Location (optional)<input maxLength={160} value={appointment.location} onChange={(event) => updateAppointment(appointment.id, { location: event.target.value })} /></label>
        <label>Notes (optional)<textarea maxLength={300} value={appointment.notes} onChange={(event) => updateAppointment(appointment.id, { notes: event.target.value })} /></label>
        <button className="text-button remove-button" type="button" onClick={() => edit({ appointments: draft.appointments.filter(({ id }) => id !== appointment.id) })}>Remove appointment</button>
      </fieldset>)}
      <button className="button secondary" type="button" onClick={() => edit({ appointments: [...draft.appointments, {
        id: crypto.randomUUID(), title: '', date: '', time: '', location: '', notes: '',
      }] })}><Plus size={18} aria-hidden="true" /> Add appointment</button>
    </section>
    {error && <Notice error>{error}</Notice>}
    <label className="checkbox-label"><input type="checkbox" checked={checked} onChange={(event) => setChecked(event.target.checked)} /> I’ve checked the details against the original document.</label>
    <button className="button primary w-full" type="submit" disabled={!checked || busy}>{busy ? 'Saving…' : 'Confirm document'}</button>
  </form>
}
