(() => {
  "use strict";

  const preferenceKey = 'leadops-language';
  const staticText = [];
  const attributes = [];
  const dynamicText = new WeakMap();
  let language = 'en';
  try {
    if (localStorage.getItem(preferenceKey) === 'uk') language = 'uk';
  } catch {}

  const ukrainian = new Map(`
LeadOps AI | Solar enquiry demo=>LeadOps AI | Демо прийому заявок
LeadOps AI | Manager review=>LeadOps AI | Перевірка менеджером
Skip to workspace=>Перейти до робочої області
Solar workspace=>Робоча область заявок
Color theme=>Колірна тема
System theme=>Системна тема
Light theme=>Світла тема
Dark theme=>Темна тема
Language=>Мова
Enquiry navigation=>Навігація заявкою
Enquiry intake=>Прийом заявок
Send a synthetic residential solar enquiry and review the call findings.=>Надішліть тестову заявку на встановлення сонячних панелей і перегляньте висновки за дзвінком.
Getting started=>Як почати
Choose a city and campaign source, then select=>Виберіть місто й джерело кампанії та натисніть
Send demo enquiry=>Надіслати тестову заявку
Once delivery is confirmed, select=>Після підтвердження доставки натисніть
Open manager review=>Відкрити перевірку менеджером
in CRM delivery.=>у блоці доставки до CRM.
Choose=>Натисніть
Use demo recording=>Використати тестовий запис
and=>і
Qualify recording=>Проаналізувати запис
, then review the findings before approving them.=>, а потім перевірте висновки перед схваленням.
Connect n8n and HubSpot=>Підключити n8n і HubSpot
This preview simulates n8n, HubSpot, and AI. To send enquiries to your own CRM, use the integrated launch command below.=>У демо n8n, HubSpot і ШІ імітуються. Щоб надсилати заявки до своєї CRM, скористайтеся наведеною нижче командою запуску з інтеграціями.
Start local n8n and open its editor. On Windows, run=>Запустіть локальний n8n і відкрийте його редактор. У Windows виконайте
In HubSpot, go to=>У HubSpot відкрийте
. Create a key with access to the CRM contacts and tasks used by LeadOps. In n8n, create a=>. Створіть ключ із доступом до контактів і завдань CRM, які використовує LeadOps. У n8n створіть облікові дані типу
credential and assign it to the HubSpot HTTP Request nodes.=>і виберіть їх у вузлах HTTP Request для HubSpot.
Import=>Імпортуйте
and the summary and survey workflows listed below. Select your HubSpot credential in each workflow.=>і наведені нижче процеси для резюме й огляду. У кожному процесі виберіть облікові дані HubSpot.
On the summary, survey, and optional WhatsApp Webhook nodes, assign a=>У вузлах Webhook для резюме, огляду й необов’язкової історії WhatsApp виберіть облікові дані
credential with the header=>із заголовком
. Use the same secret for=>. Вкажіть той самий секрет для
in your local=>у локальному файлі
Publish the workflows in n8n so LeadOps can reach their production webhook URLs.=>Опублікуйте процеси в n8n, щоб LeadOps міг звертатися до їхніх робочих URL вебхуків.
Add=>Додайте
, and=>та
to=>у файл
for call qualification. From the repository folder, start the integrated app with=>для аналізу дзвінків. Із папки репозиторію запустіть застосунок з інтеграціями командою
In=>У папці
, import=>імпортуйте
. Import=>. Імпортуйте
to try sample message history. To use the built-in demo recording in the integrated app, generate it on Windows with=>, щоб спробувати тестову історію повідомлень. Для використання вбудованого запису в режимі інтеграцій згенеруйте його у Windows командою
or upload a staged stereo WAV.=>або завантажте підготовлений стереофайл WAV.
LeadOps defaults to local n8n on port 5678. For a different n8n address, configure the production webhook URLs using=>За замовчуванням LeadOps використовує локальний n8n на порту 5678. Якщо адреса інша, задайте робочі URL вебхуків у змінних
Open local n8n=>Відкрити локальний n8n
Open HubSpot=>Відкрити HubSpot
Enquiry details=>Дані заявки
Demo email=>Тестова електронна адреса
City=>Місто
Search cities=>Пошук міста
Type a city name=>Введіть назву міста
No matching cities. Try another spelling.=>Місто не знайдено. Спробуйте інший варіант написання.
Choose a city from the list.=>Виберіть місто зі списку.
Campaign source=>Джерело кампанії
Organic search=>Органічний пошук
Organic social=>Органічний трафік із соцмереж
Referral=>Перехід за посиланням
Email campaign=>Email-кампанія
Direct visit=>Прямий перехід
New demo enquiry=>Нова тестова заявка
CRM delivery=>Доставка до CRM
Awaiting enquiry=>Очікуємо заявку
Go to HubSpot=>Перейти до HubSpot
HubSpot contact=>Контакт у HubSpot
Follow-up task=>Завдання для подальшого зв’язку
Manager review=>Перевірка менеджером
Review the call evidence, approve the summary, and confirm a roof survey.=>Перевірте цитати з дзвінка, схваліть резюме й підтвердьте огляд даху.
Call recording=>Запис дзвінка
Choose file=>Вибрати файл
No file selected=>Файл не вибрано
Demo recording selected=>Вибрано тестовий запис
YYYY-MM-DD=>ДД.ММ.РРРР
Enter a valid survey date in YYYY-MM-DD format.=>Введіть дійсну дату огляду у форматі ДД.ММ.РРРР.
Qualification draft=>Чернетка аналізу
Use the demo recording or choose a staged stereo WAV with the manager on channel 1 and the lead on channel 2. Qualifying sends the recording to Deepgram and the transcript to the configured AI provider.=>Виберіть тестовий запис або підготовлений стереофайл WAV, де менеджер на першому каналі, а клієнт на другому. Під час аналізу запис надсилається до Deepgram, а транскрипція до налаштованого провайдера ШІ.
If this message stays visible, open this HTML file directly in your browser to enable the review controls.=>Якщо це повідомлення не зникає, відкрийте HTML-файл безпосередньо в браузері, щоб увімкнути керування перевіркою.
Qualification and evidence=>Висновки й цитати
Qualification findings=>Висновки за дзвінком
Save draft changes=>Зберегти зміни в чернетці
I reviewed these findings and quotes.=>Я перевірив(-ла) висновки й цитати.
Save approved summary to HubSpot=>Зберегти схвалене резюме в HubSpot
Confirm survey=>Підтвердити огляд
Enter the agreed date and time in Europe/Kyiv.=>Введіть погоджені дату й час у часовому поясі Europe/Kyiv.
Survey date=>Дата огляду
Survey time=>Час огляду
Review note (optional)=>Примітка до перевірки (необов’язково)
I confirmed this exact date and time with the lead.=>Я погодив(-ла) цю дату й час із клієнтом.
Download confirmed review=>Завантажити підтверджену перевірку
Download calendar event=>Завантажити подію календаря
WhatsApp history=>Історія WhatsApp
Set up WhatsApp history=>Налаштувати історію WhatsApp
This workflow saves the sample messages shown here. Live WhatsApp sync requires a separate integration.=>Цей процес зберігає показані тут тестові повідомлення. Синхронізація реальних повідомлень WhatsApp потребує окремої інтеграції.
into n8n.=>у n8n.
Select your HubSpot Service Key on the three HubSpot request nodes.=>Виберіть облікові дані HubSpot Service Key у трьох вузлах запитів до HubSpot.
On the Webhook node, use Header Auth with=>У вузлі Webhook виберіть Header Auth із заголовком
and the same value as=>і тим самим значенням, що й у
Publish the workflow, then use the save button below. If you use a different n8n address, set=>Опублікуйте процес, а потім натисніть кнопку збереження нижче. Якщо адреса n8n відрізняється, задайте у змінній
to its production webhook URL and restart LeadOps.=>робочий URL вебхука й перезапустіть LeadOps.
For live sync, import the live workflow into n8n. It saves incoming text as notes on contacts with one exact match on their configured WhatsApp number.=>Для синхронізації реальних повідомлень імпортуйте відповідний процес у n8n. Він зберігає вхідний текст як примітки до контактів, якщо вказаний номер WhatsApp точно збігається в одному записі.
Download live WhatsApp workflow=>Завантажити процес синхронізації WhatsApp
If intake was already configured, update its Prepare solar enquiry node before using the expanded list of cities and sources. The updated workflow contains the new validation and campaign mapping.=>Якщо прийом заявок уже налаштовано, оновіть вузол Prepare solar enquiry перед використанням розширеного списку міст і джерел. Оновлений процес містить нові правила перевірки й відповідність кампаній.
Download updated intake workflow=>Завантажити оновлений процес прийому заявок
WhatsApp Business Cloud setup=>Налаштування WhatsApp Business Cloud
Review this sample conversation before adding it to the HubSpot task.=>Перегляньте тестову переписку перед додаванням до завдання HubSpot.
Save sample WhatsApp history to HubSpot=>Зберегти тестову переписку WhatsApp у HubSpot
Test call=>Тестовий дзвінок
Set up Twilio test calls=>Налаштувати тестові дзвінки Twilio
Set=>Вкажіть
to your Twilio number. Set=>свій номер Twilio. У змінних
to two distinct test numbers in international format. On a Twilio trial, verify both recipient numbers.=>вкажіть два різні тестові номери в міжнародному форматі. Для пробного акаунта Twilio підтвердьте обидва номери одержувачів.
Restart LeadOps, confirm that both participants are expecting the call, then choose Start test call.=>Перезапустіть LeadOps, підтвердьте, що обидва учасники очікують на дзвінок, і натисніть «Запустити тестовий дзвінок».
This test places a call without recording it. To try call qualification, use the staged recording above.=>Цей тест здійснює дзвінок без запису. Щоб спробувати аналіз дзвінка, використайте підготовлений запис вище.
Twilio Voice setup=>Налаштування Twilio Voice
Twilio calls the manager first. After the manager answers, it calls the configured test participant.=>Twilio спочатку телефонує менеджеру. Коли менеджер відповість, Twilio зателефонує налаштованому тестовому учаснику.
Both test participants are expecting the call.=>Обидва тестові учасники очікують на дзвінок.
Start test call=>Запустити тестовий дзвінок
Send the enquiry to see its HubSpot contact and follow-up task here.=>Надішліть заявку, щоб побачити тут контакт і завдання в HubSpot.
Sending=>Надсилання
Waiting for n8n to confirm delivery.=>Очікуємо підтвердження доставки від n8n.
Delivered=>Доставлено
Task created. You can now review the call evidence for this enquiry.=>Завдання створено. Тепер можна перевірити висновки за дзвінком для цієї заявки.
Existing task reused. You can now review the call evidence for this enquiry.=>Використано наявне завдання. Тепер можна перевірити висновки за дзвінком для цієї заявки.
Resend same enquiry=>Повторно надіслати цю заявку
Unconfirmed=>Не підтверджено
The local preview could not deliver the enquiry. Restart the preview and try again.=>Локальне демо не доставило заявку. Перезапустіть демо й спробуйте ще раз.
Check that n8n is running, the intake workflow is published, and its HubSpot credential is selected. Then retry this enquiry.=>Перевірте, чи працює n8n, чи опубліковано процес прийому заявок і чи вибрано облікові дані HubSpot. Потім надішліть заявку повторно.
Retry same enquiry=>Повторити надсилання цієї заявки
Preview · simulated integrations=>Демо · імітація інтеграцій
Integrated mode · synthetic enquiry=>Реальні інтеграції · тестова заявка
Preview submissions and approvals stay in this demo. To send enquiries to your own HubSpot account, follow the setup steps below.=>Заявки й підтвердження залишаються в демо. Щоб надсилати заявки у свій HubSpot, виконайте налаштування нижче.
The demo includes a staged stereo recording. You can also upload your own staged stereo WAV.=>Демо містить постановочний стереозапис. Ви також можете завантажити власний постановочний стереофайл WAV.
Sample conversation for this enquiry.=>Приклад розмови для цієї заявки.
Download Twilio WhatsApp workflow=>Завантажити процес Twilio WhatsApp
Download experimental Meta WhatsApp workflow=>Завантажити експериментальний процес Meta WhatsApp
Showing sample findings. Select a stereo WAV to qualify a recording.=>Показано приклад висновків. Виберіть стереофайл WAV, щоб проаналізувати запис.
Showing sample findings. Recording qualification is available once the AI and transcription providers are configured.=>Показано приклад висновків. Аналіз запису буде доступний після налаштування ШІ й транскрипції.
Original recording attached. You can play the cited excerpts.=>Оригінальний запис додано. Можна прослухати цитовані уривки.
This WAV differs from the saved draft. Choose the original to play its citations.=>Цей WAV відрізняється від збереженої чернетки. Виберіть оригінал, щоб прослухати цитати.
Saved draft restored. To play its citations, attach the original WAV.=>Чернетку відновлено. Додайте оригінальний WAV, щоб прослухати цитати.
Interest=>Зацікавленість
Property=>Об’єкт
Survey availability=>Доступний час для огляду
Concern=>Занепокоєння
Suggested next action=>Запропонована наступна дія
Edit {label}=>Редагувати — {label}
Include in summary=>Додати до резюме
Select the qualification JSON to show its evidence.=>Виберіть JSON із результатами аналізу, щоб переглянути цитати.
No finding in the draft.=>У чернетці немає висновку.
Unsaved changes.=>Є незбережені зміни.
Play from {start} · ends at {end}=>Відтворити з {start} · до {end}
This timestamp is outside the selected recording.=>Ця позначка часу виходить за межі вибраного запису.
The selected audio could not be played.=>Не вдалося відтворити вибраний аудіофайл.
HubSpot contact {id}=>Контакт у HubSpot {id}
No HubSpot contact ID in the draft.=>У чернетці немає ID контакту HubSpot.
Confirm & sync=>Підтвердити й синхронізувати
Loading the review for this enquiry.=>Завантажуємо перевірку цієї заявки.
A test call has already been requested for this enquiry. Check Twilio for its status.=>Тестовий дзвінок для цієї заявки вже замовлено. Перевірте його статус у Twilio.
Configure Twilio and both test numbers on the local server to enable this.=>Щоб увімкнути цю дію, налаштуйте Twilio й обидва тестові номери на локальному сервері.
This demo enquiry is unavailable. Open manager review from a delivered enquiry.=>Ця тестова заявка недоступна. Відкрийте перевірку з доставленої заявки.
Saving the sample conversation to HubSpot.=>Зберігаємо тестову переписку в HubSpot.
Sample WhatsApp history saved in HubSpot.=>Тестову переписку WhatsApp збережено в HubSpot.
This sample history is already saved in HubSpot.=>Цю тестову переписку вже збережено в HubSpot.
The task already has different WhatsApp history. Review it in HubSpot.=>У завданні вже є інша переписка WhatsApp. Перевірте її в HubSpot.
Publish the WhatsApp history workflow in n8n to enable this.=>Щоб увімкнути цю дію, опублікуйте процес для історії WhatsApp у n8n.
Another update is in progress for this enquiry. Try again shortly.=>Для цієї заявки вже триває оновлення. Спробуйте трохи пізніше.
The HubSpot update could not be confirmed.=>Не вдалося підтвердити оновлення в HubSpot.
Requesting the test call.=>Надсилаємо запит на тестовий дзвінок.
Twilio accepted the request. Answer the call on the manager phone.=>Twilio прийняв запит. Відповідайте на дзвінок із телефону менеджера.
A test call was already requested for this enquiry.=>Тестовий дзвінок для цієї заявки вже замовлено.
Twilio rejected the call. Check the Twilio console before retrying.=>Twilio відхилив дзвінок. Перед повторною спробою перевірте консоль Twilio.
The call could not be confirmed. Check the Twilio call log before trying another enquiry.=>Не вдалося підтвердити дзвінок. Перевірте журнал Twilio перед спробою з іншою заявкою.
Choose a valid pending qualification JSON file.=>Виберіть дійсний JSON із чернеткою аналізу.
Qualify replacement recording=>Проаналізувати інший запис
No saved recording draft. Showing sample findings. Select a stereo WAV or use the demo recording, then click Qualify recording.=>Збереженої чернетки немає. Показано тестові висновки. Виберіть стереофайл WAV або тестовий запис і натисніть «Проаналізувати запис».
Requalify this recording=>Повторно проаналізувати запис
Original recording attached. You can play the cited excerpts. Requalifying replaces this draft and its edits.=>Оригінальний запис додано. Тепер можна відтворити уривки. Повторний аналіз замінить чернетку разом із правками.
This WAV differs from the saved draft. Choose the original to play its citations, or qualify this WAV to replace the draft.=>Цей WAV відрізняється від запису в чернетці. Виберіть оригінал, щоб прослухати цитати, або проаналізуйте цей WAV, щоб замінити чернетку.
Saved draft restored. To play its citations, select the original WAV or use the same demo recording.=>Збережену чернетку відновлено. Для прослуховування цитат виберіть оригінальний WAV або той самий тестовий запис.
Choose a stereo WAV no larger than 20 MiB.=>Виберіть стереофайл WAV розміром до 20 МіБ.
Could not read this recording. Select the WAV again.=>Не вдалося прочитати запис. Виберіть WAV повторно.
Loading the staged demo recording.=>Завантажуємо підготовлений тестовий запис.
The demo recording is missing. Choose a WAV or generate the sample from the setup guide.=>Тестового запису немає. Виберіть WAV або створіть його за інструкцією з налаштування.
Restart LeadOps to enable the demo recording, or choose a WAV.=>Перезапустіть LeadOps, щоб увімкнути тестовий запис, або виберіть WAV.
The demo recording could not be loaded. You can choose a WAV instead.=>Не вдалося завантажити тестовий запис. Можна вибрати файл WAV.
Transcribing and qualifying the call…=>Транскрибуємо й аналізуємо дзвінок…
Choose a stereo WAV with the manager and lead on separate channels.=>Виберіть стереофайл WAV, де менеджер і клієнт записані на окремих каналах.
Check the transcription and AI keys in the local server configuration.=>Перевірте ключі транскрипції та ШІ в налаштуваннях локального сервера.
Another recording is being qualified. Try again shortly.=>Зараз аналізується інший запис. Спробуйте трохи пізніше.
A HubSpot update is in progress. Try again shortly.=>Триває оновлення в HubSpot. Спробуйте трохи пізніше.
Qualification failed. Check the local server log and try again.=>Не вдалося проаналізувати запис. Перевірте журнал локального сервера й спробуйте ще раз.
Enter text for each included finding, or uncheck it.=>Введіть текст для кожного вибраного висновку або зніміть позначку.
This draft changed. Reload the enquiry to review the current version.=>Чернетка змінилася. Перезавантажте заявку, щоб переглянути актуальну версію.
Could not save your draft changes. Try again.=>Не вдалося зберегти правки в чернетці. Спробуйте ще раз.
Draft changes saved for this enquiry.=>Зміни в чернетці збережено.
Saving the approved summary to HubSpot.=>Зберігаємо схвалене резюме в HubSpot.
Approved call summary saved in HubSpot.=>Схвалене резюме дзвінка збережено в HubSpot.
This approved summary is already saved in HubSpot.=>Це схвалене резюме вже збережено в HubSpot.
A different approved summary already exists. Review the task in HubSpot.=>Інше схвалене резюме вже існує. Перевірте завдання в HubSpot.
This draft was replaced. Reload the enquiry to review its current draft.=>Чернетку замінено. Перезавантажте заявку, щоб переглянути актуальну чернетку.
This draft has newer edits. Reload the enquiry before approving.=>У чернетці є новіші правки. Перезавантажте заявку перед схваленням.
A recording is being qualified for this enquiry. Reload when it finishes.=>Для цієї заявки триває аналіз запису. Перезавантажте сторінку після завершення.
Publish the approved-summary workflow in n8n to enable this action.=>Щоб увімкнути цю дію, опублікуйте процес схваленого резюме в n8n.
This draft has no findings to save or exceeds the summary limit.=>У чернетці немає висновків для збереження або перевищено ліміт довжини резюме.
Each included edit must have between 1 and 500 characters.=>Кожен вибраний змінений висновок має містити від 1 до 500 символів.
The HubSpot summary update could not be confirmed.=>Не вдалося підтвердити оновлення резюме в HubSpot.
The browser could not load this recording.=>Браузер не зміг завантажити запис.
Syncing the confirmed survey to HubSpot.=>Синхронізуємо підтверджений огляд із HubSpot.
Survey confirmation saved in HubSpot.=>Підтвердження огляду збережено в HubSpot.
This survey time is already saved in HubSpot.=>Цей час огляду вже збережено в HubSpot.
This task already has a different survey time. Check the task in HubSpot.=>У завданні вже є інший час огляду. Перевірте завдання в HubSpot.
Survey sync is unavailable until the n8n webhook is configured.=>Синхронізація огляду недоступна, доки не налаштовано вебхук n8n.
A sync is already in progress for this enquiry. Try again shortly.=>Синхронізація цієї заявки вже триває. Спробуйте трохи пізніше.
This Kyiv time is skipped or occurs twice when the clocks change. Confirm a different time.=>Через переведення годинника цей час у Києві пропускається або повторюється. Погодьте інший час.
Restart LeadOps to enable the calendar download.=>Перезапустіть LeadOps, щоб увімкнути завантаження події календаря.
HubSpot sync could not be confirmed. Check n8n and try again.=>Не вдалося підтвердити синхронізацію з HubSpot. Перевірте n8n і спробуйте ще раз.
Confirmed review exported. The JSON file is ready for handoff.=>Підтверджену перевірку експортовано. JSON-файл готовий до передавання.
`.trim().split('\n').map(line => line.split('=>')));

  function translate(message, values = {}) {
    const template = language === 'uk' ? ukrainian.get(message) ?? message : message;
    return template.replace(/\{(\w+)\}/g, (token, key) => Object.hasOwn(values, key) ? values[key] : token);
  }

  function applyLanguage() {
    document.documentElement.lang = language;
    for (const [node, original, message] of staticText) {
      if (node.isConnected) node.data = language === 'en'
        ? original
        : original.replace(original.trim(), translate(message));
    }
    for (const [element, name, message] of attributes) {
      if (element.isConnected) element.setAttribute(name, translate(message));
    }
    for (const option of document.querySelectorAll('option[data-uk]')) {
      option.textContent = language === 'uk' ? option.dataset.uk : option.value;
    }
    for (const element of document.querySelectorAll('*')) {
      for (const render of dynamicText.get(element) ?? []) render();
    }
    document.dispatchEvent(new Event('leadops:languagechange'));
  }

  function bind(element, render) {
    if (dynamicText.has(element)) dynamicText.get(element).push(render);
    else dynamicText.set(element, [render]);
    render();
  }

  window.leadopsLocale = {
    text(element, message, values) {
      const render = () => { element.textContent = translate(message, values); };
      dynamicText.set(element, [render]);
      render();
    },
    label(element, message, label) {
      bind(element, () => element.setAttribute('aria-label', translate(message, { label: translate(label) })));
    },
  };

  document.addEventListener('DOMContentLoaded', () => {
    const walker = document.createTreeWalker(document.documentElement, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const message = node.data.trim().replace(/\s+/g, ' ');
      if (ukrainian.has(message) && !dynamicText.has(node.parentElement) &&
          !node.parentElement.closest('script, style, code, #findings, #whatsapp-messages')) {
        staticText.push([node, node.data, message]);
      }
    }
    for (const element of document.querySelectorAll('[aria-label], [title], [placeholder]')) {
      for (const name of ['aria-label', 'title', 'placeholder']) {
        const message = element.getAttribute(name);
        if (ukrainian.has(message)) attributes.push([element, name, message]);
      }
    }
    for (const option of document.querySelectorAll('input[name="site-language"]')) {
      option.checked = option.value === language;
      option.addEventListener('change', () => {
        language = option.value;
        try { localStorage.setItem(preferenceKey, language); } catch {}
        applyLanguage();
      });
    }
    applyLanguage();
  });
})();
