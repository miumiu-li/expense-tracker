import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import type { Session } from '@supabase/supabase-js'
import { isSupabaseConfigured, supabase } from './supabase'

const categories = [
  { name: 'Еда', icon: '🥑', color: 'mint' },
  { name: 'Транспорт', icon: '🚌', color: 'blue' },
  { name: 'Жильё', icon: '🏠', color: 'peach' },
  { name: 'Учёба', icon: '📚', color: 'lavender' },
  { name: 'Развлечения', icon: '🎧', color: 'pink' },
  { name: 'Другое', icon: '✳️', color: 'yellow' },
] as const

type Category = (typeof categories)[number]['name']
type Expense = {
  id: string
  amount: number
  category: Category
  description: string | null
  spent_on: string
}

const currency = new Intl.NumberFormat('ru-RU', {
  style: 'currency',
  currency: 'RUB',
  maximumFractionDigits: 2,
})

function localDate(date = new Date()) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function monthLabel(month: string) {
  const [year, value] = month.split('-').map(Number)
  return new Intl.DateTimeFormat('ru-RU', {
    month: 'long',
    year: 'numeric',
  }).format(new Date(year, value - 1, 1))
}

function App() {
  const [session, setSession] = useState<Session | null>(null)
  const [authLoading, setAuthLoading] = useState(true)
  const [email, setEmail] = useState('')
  const [linkSent, setLinkSent] = useState(false)
  const [month, setMonth] = useState(localDate().slice(0, 7))
  const [expenses, setExpenses] = useState<Expense[]>([])
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [message, setMessage] = useState('')
  const [form, setForm] = useState({
    amount: '',
    category: 'Еда' as Category,
    description: '',
    spent_on: localDate(),
  })

  useEffect(() => {
    if (!supabase) {
      setAuthLoading(false)
      return
    }

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession)
      setAuthLoading(false)
    })

    supabase.auth
      .getSession()
      .then(({ data, error }) => {
        if (error) throw error
        setSession(data.session)
      })
      .catch((error: Error) => setMessage(error.message))
      .finally(() => setAuthLoading(false))

    return () => subscription.unsubscribe()
  }, [])

  const monthRange = useMemo(() => {
    const [year, value] = month.split('-').map(Number)
    const start = `${month}-01`
    const nextMonth = new Date(year, value, 1)
    return { start, end: localDate(nextMonth) }
  }, [month])

  const loadExpenses = useCallback(async () => {
    if (!supabase || !session) return
    setLoading(true)
    setMessage('')
    const { data, error } = await supabase
      .from('expenses')
      .select('id, amount, category, description, spent_on')
      .gte('spent_on', monthRange.start)
      .lt('spent_on', monthRange.end)
      .order('spent_on', { ascending: false })
      .order('created_at', { ascending: false })

    if (error) {
      setMessage(`Не удалось загрузить расходы: ${error.message}`)
    } else {
      setExpenses((data ?? []) as Expense[])
    }
    setLoading(false)
  }, [monthRange, session])

  useEffect(() => {
    void loadExpenses()
  }, [loadExpenses])

  const categoryTotals = useMemo(
    () =>
      categories.map((category) => ({
        ...category,
        total: expenses
          .filter((expense) => expense.category === category.name)
          .reduce((sum, expense) => sum + Number(expense.amount), 0),
      })),
    [expenses],
  )

  const total = expenses.reduce(
    (sum, expense) => sum + Number(expense.amount),
    0,
  )

  async function sendMagicLink(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!supabase) return
    setSaving(true)
    setMessage('')
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: { emailRedirectTo: window.location.origin },
    })
    if (error) {
      setMessage(`Не удалось отправить ссылку: ${error.message}`)
    } else {
      setLinkSent(true)
    }
    setSaving(false)
  }

  async function addExpense(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!supabase || !session?.user) return
    const amount = Number(form.amount.replace(',', '.'))
    if (!Number.isFinite(amount) || amount <= 0) {
      setMessage('Введите сумму больше нуля.')
      return
    }
    setSaving(true)
    setMessage('')
    const { error } = await supabase.from('expenses').insert({
      user_id: session.user.id,
      amount,
      category: form.category,
      description: form.description.trim() || null,
      spent_on: form.spent_on,
    })
    if (error) {
      setMessage(`Не удалось добавить расход: ${error.message}`)
    } else {
      setForm({ amount: '', category: 'Еда', description: '', spent_on: localDate() })
      await loadExpenses()
    }
    setSaving(false)
  }

  async function deleteExpense(id: string) {
    if (!supabase) return
    setDeletingId(id)
    setMessage('')
    const { error } = await supabase.from('expenses').delete().eq('id', id)
    if (error) {
      setMessage(`Не удалось удалить расход: ${error.message}`)
    } else {
      setExpenses((current) => current.filter((expense) => expense.id !== id))
    }
    setDeletingId(null)
  }

  async function signOut() {
    if (!supabase) return
    const { error } = await supabase.auth.signOut()
    if (error) setMessage(`Не удалось выйти: ${error.message}`)
  }

  function changeMonth(offset: number) {
    const [year, value] = month.split('-').map(Number)
    setMonth(localDate(new Date(year, value - 1 + offset, 1)).slice(0, 7))
  }

  if (!isSupabaseConfigured) {
    return (
      <main className="setup-screen">
        <div className="setup-card">
          <div className="brand-mark">₽</div>
          <p className="eyebrow">КОШЕЛЁК · ДЛЯ СТУДЕНТОВ</p>
          <h1>Почти готово!</h1>
          <p>
            Добавьте ключи проекта Supabase в файл <code>.env</code>, чтобы
            включить вход и хранение расходов.
          </p>
          <div className="setup-note">
            Скопируйте <code>.env.example</code> в <code>.env</code> и заполните
            URL проекта и публичный anon key.
          </div>
        </div>
      </main>
    )
  }

  if (authLoading) {
    return <main className="loading-screen">Загружаем ваш кошелёк…</main>
  }

  if (!session) {
    return (
      <main className="login-screen">
        <div className="login-card">
          <div className="brand-mark">₽</div>
          <p className="eyebrow">КОШЕЛЁК · ДЛЯ СТУДЕНТОВ</p>
          <h1>{linkSent ? 'Проверьте почту' : 'Держи расходы под контролем'}</h1>
          <p className="login-copy">
            {linkSent
              ? `Мы отправили ссылку для входа на ${email}.`
              : 'Войдите по почте — пароль не понадобится.'}
          </p>
          {!linkSent && (
            <form className="login-form" onSubmit={sendMagicLink}>
              <label htmlFor="email">Электронная почта</label>
              <input
                id="email"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
              />
              <button className="button button-primary full-width" disabled={saving}>
                {saving ? 'Отправляем…' : 'Получить ссылку для входа'}
              </button>
            </form>
          )}
          {message && <p className="notice" role="alert">{message}</p>}
          <p className="login-footnote">Бесплатно · Просто · Только ваши данные</p>
        </div>
        <div className="login-decoration decoration-one" />
        <div className="login-decoration decoration-two" />
      </main>
    )
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <a className="brand" href="/" aria-label="Кошелёк — на главную">
          <span className="brand-mark small">₽</span>
          <span>кошелёк</span>
        </a>
        <div className="account">
          <span className="account-email">{session.user.email}</span>
          <button className="text-button" onClick={signOut}>Выйти</button>
        </div>
      </header>

      <div className="dashboard">
        <section className="page-heading">
          <div>
            <p className="eyebrow">ТВОИ ФИНАНСЫ</p>
            <h1>Всё по полочкам.</h1>
            <p className="subtitle">Маленькие траты — большая картина.</p>
          </div>
          <div className="month-picker" aria-label="Выбрать месяц">
            <button onClick={() => changeMonth(-1)} aria-label="Предыдущий месяц">‹</button>
            <span>{monthLabel(month)}</span>
            <button onClick={() => changeMonth(1)} aria-label="Следующий месяц">›</button>
          </div>
        </section>

        {message && <p className="notice dashboard-notice" role="alert">{message}</p>}

        <section className="summary-card">
          <div>
            <p className="summary-label">РАСХОДЫ ЗА МЕСЯЦ</p>
            <p className="summary-total">{currency.format(total)}</p>
            <p className="summary-hint">{expenses.length} {expenses.length === 1 ? 'покупка' : expenses.length > 1 && expenses.length < 5 ? 'покупки' : 'покупок'} записано</p>
          </div>
          <div className="summary-illustration" aria-hidden="true">
            <span className="coin coin-one">₽</span>
            <span className="coin coin-two">✳</span>
            <span className="coin coin-three">₽</span>
          </div>
        </section>

        <section className="category-section">
          <div className="section-title">
            <div>
              <p className="eyebrow">РАЗБИВКА</p>
              <h2>Куда уходят деньги</h2>
            </div>
          </div>
          <div className="category-grid">
            {categoryTotals.map((category) => {
              const share = total ? (category.total / total) * 100 : 0
              return (
                <article className="category-card" key={category.name}>
                  <div className={`category-icon ${category.color}`}>{category.icon}</div>
                  <div className="category-info">
                    <div className="category-line">
                      <span>{category.name}</span>
                      <strong>{currency.format(category.total)}</strong>
                    </div>
                    <div className="progress-track">
                      <div className={`progress-fill ${category.color}`} style={{ width: `${share}%` }} />
                    </div>
                  </div>
                </article>
              )
            })}
          </div>
        </section>

        <div className="content-grid">
          <section className="expenses-section">
            <div className="section-title">
              <div>
                <p className="eyebrow">ИСТОРИЯ</p>
                <h2>Расходы</h2>
              </div>
              <span className="count-badge">{expenses.length}</span>
            </div>
            <div className="expense-list">
              {loading ? (
                <p className="empty-state">Загружаем расходы…</p>
              ) : expenses.length === 0 ? (
                <div className="empty-state">
                  <span className="empty-icon">🧾</span>
                  <strong>Пока здесь пусто</strong>
                  <span>Добавьте первую трату за этот месяц.</span>
                </div>
              ) : (
                expenses.map((expense) => {
                  const category = categories.find((item) => item.name === expense.category)
                  return (
                    <article className="expense-row" key={expense.id}>
                      <div className={`category-icon ${category?.color ?? 'mint'}`}>
                        {category?.icon ?? '✳️'}
                      </div>
                      <div className="expense-description">
                        <strong>{expense.description || expense.category}</strong>
                        <span>
                          {expense.description ? `${expense.category} · ` : ''}
                          {new Intl.DateTimeFormat('ru-RU', {
                            day: 'numeric',
                            month: 'short',
                          }).format(new Date(`${expense.spent_on}T12:00:00`))}
                        </span>
                      </div>
                      <strong className="expense-amount">−{currency.format(Number(expense.amount))}</strong>
                      <button
                        className="delete-button"
                        onClick={() => void deleteExpense(expense.id)}
                        disabled={deletingId === expense.id}
                        aria-label={`Удалить расход: ${expense.description || expense.category}`}
                        title="Удалить"
                      >
                        {deletingId === expense.id ? '…' : '×'}
                      </button>
                    </article>
                  )
                })
              )}
            </div>
          </section>

          <section className="add-section">
            <div className="section-title">
              <div>
                <p className="eyebrow">НОВАЯ ЗАПИСЬ</p>
                <h2>Добавить расход</h2>
              </div>
            </div>
            <form className="expense-form" onSubmit={addExpense}>
              <label htmlFor="amount">Сумма, ₽</label>
              <div className="amount-input-wrap">
                <input
                  id="amount"
                  type="number"
                  inputMode="decimal"
                  min="0.01"
                  step="0.01"
                  placeholder="0"
                  value={form.amount}
                  onChange={(event) => setForm({ ...form, amount: event.target.value })}
                  required
                />
                <span>₽</span>
              </div>

              <label htmlFor="category">Категория</label>
              <select
                id="category"
                value={form.category}
                onChange={(event) => setForm({ ...form, category: event.target.value as Category })}
              >
                {categories.map((category) => (
                  <option key={category.name} value={category.name}>
                    {category.icon} {category.name}
                  </option>
                ))}
              </select>

              <label htmlFor="description">На что потратили?</label>
              <input
                id="description"
                type="text"
                maxLength={120}
                placeholder="Например, обед в столовой"
                value={form.description}
                onChange={(event) => setForm({ ...form, description: event.target.value })}
              />

              <label htmlFor="spent-on">Дата</label>
              <input
                id="spent-on"
                type="date"
                value={form.spent_on}
                onChange={(event) => setForm({ ...form, spent_on: event.target.value })}
                required
              />

              <button className="button button-primary full-width add-button" disabled={saving}>
                <span>＋</span> {saving ? 'Сохраняем…' : 'Добавить расход'}
              </button>
            </form>
          </section>
        </div>
        <footer className="footer-note">Твои деньги — твои правила. 💚</footer>
      </div>
    </main>
  )
}

export default App
