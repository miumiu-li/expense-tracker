# Кошелёк — трекер расходов для студентов

Адаптивное приложение на русском языке: вход по email-ссылке, личный список расходов, удаление записей и суммы по категориям за выбранный месяц. Данные разделены по пользователям политиками Supabase RLS.

## Запуск локально

1. Установите Node.js и Git.
2. Установите зависимости: `npm install`.
3. Создайте бесплатный проект в [Supabase](https://supabase.com/).
4. В Supabase откройте SQL Editor, выполните содержимое `supabase/schema.sql`.
5. В Authentication → URL Configuration укажите `http://127.0.0.1:5173` в Site URL и Redirect URLs. В Authentication → Sign In / Providers включите Email и регистрацию пользователей.
6. Если `expenses` не доступна через API, откройте Integrations → Data API → Settings и выставьте только `public.expenses` в Exposed tables. Оставьте автоматическое добавление новых таблиц выключенным.
7. Скопируйте `.env.example` в `.env` и укажите Project URL и Publishable key из Project Settings → API Keys.
8. Запустите `npm run dev -- --host 127.0.0.1`.

Для production-сборки используйте `npm run build`.

## Публикация на Vercel

Импортируйте репозиторий в Vercel, оставьте команду сборки `npm run build` и добавьте переменные `VITE_SUPABASE_URL` и `VITE_SUPABASE_PUBLISHABLE_KEY` в настройках проекта. После публикации добавьте URL Vercel в Site URL и список разрешённых Redirect URLs в Supabase Auth.

Production-ветка — `main`: каждый push в неё запускает новый deployment в Vercel.

Publishable key предназначен для клиентского приложения; доступ к строкам ограничивают политики RLS. Не помещайте `secret` или `service_role` key в приложение или переменные `VITE_*`.
