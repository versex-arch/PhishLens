/* Example messages for the demo and the "Spot the Phish" quiz. All names and domains are fictional examples. */
(function (root) {
  'use strict';
  const SAMPLES = [
    {
      id: 'paypal-lock',
      title: 'PayPal account locked',
      phish: true,
      content: `From: "PayPal Security" <service@paypa1-secure.com>
Reply-To: help.desk.verify@gmail.com
Subject: URGENT: Your account has been suspended
Authentication-Results: mx.example.com; spf=fail smtp.mailfrom=paypa1-secure.com; dkim=none; dmarc=fail

Dear Customer,

We detected unusual activity on your account. Your account has been suspended until you verify your identity.
You must act within 24 hours or your account will be permanently closed.

<a href="http://paypal.com.account-verify.xyz/login?session=8823">https://www.paypal.com/myaccount</a>

Thank you,
PayPal Security Team`,
    },
    {
      id: 'github-legit',
      title: 'GitHub sign-in notice',
      phish: false,
      content: `From: GitHub <noreply@github.com>
Subject: [GitHub] A new SSH key was added to your account
Authentication-Results: mx.google.com; spf=pass smtp.mailfrom=github.com; dkim=pass header.d=github.com; dmarc=pass

Hey versex-arch!

A new public key was added to your account. If you added this key, no action is needed.

If you believe this key was added in error, you can remove it at https://github.com/settings/keys

Thanks,
The GitHub Team`,
    },
    {
      id: 'steam-gift',
      title: 'Free Steam gift (Discord DM)',
      phish: true,
      content: `hey bro, i accidentally reported you on steam, it's a mistake. Also there is a free nitro giveaway, claim your prize here before it expires today:
https://steamcommunlty.com/gift/activation/4821
don't tell anyone, only 50 left`,
    },
    {
      id: 'dhl-package',
      title: 'DHL delivery problem (SMS)',
      phish: true,
      content: `DHL: Your package is on hold due to an unpaid customs fee (1.99 USD). Update your payment details within 48 hours or it will be returned: bit.ly/3dhl-redeliver`,
    },
    {
      id: 'school-legit',
      title: 'Teacher reminder',
      phish: false,
      content: `From: Anna Petrova <a.petrova@college-example.edu>
Subject: Group 224 – lab report deadline moved

Hi everyone,

Quick reminder that the networking lab report is now due on Friday instead of Wednesday. Please upload it to the usual folder on the course page.

See you in class,
Anna`,
    },
    {
      id: 'ms-homograph',
      title: 'Microsoft 365 password expiry',
      phish: true,
      content: `From: Microsoft 365 <no-reply@mіcrosoft-online.com>
Subject: Password expires today

Your Office 365 password expires today. To keep using your mailbox, confirm your password below.

Keep my password: https://login.xn--mcrosoft-thh.com/office365/verify?user=you

Microsoft account team`,
    },
    {
      id: 'invoice-attachment',
      title: 'Overdue invoice',
      phish: true,
      content: `From: "Accounts Department" <billing.dept.2024@outlook.com>
Subject: Final notice - overdue invoice #44871
Content-Type: application/octet-stream; name="Invoice_44871.pdf.exe"

Hello,

Please see the attached invoice Invoice_44871.pdf.exe. Payment is overdue. Pay immediately by wire transfer to avoid legal action.

Regards`,
    },
    {
      id: 'amazon-legit',
      title: 'Amazon order shipped',
      phish: false,
      content: `From: "Amazon.com" <shipment-tracking@amazon.com>
Subject: Your Amazon.com order has shipped
Authentication-Results: mx.google.com; spf=pass smtp.mailfrom=amazon.com; dkim=pass header.d=amazon.com; dmarc=pass

Hello Alex,

Your package with "USB-C cable, 2m" has shipped and will arrive Tuesday.

Track your package: https://www.amazon.com/gp/your-account/order-history

Thanks for shopping with us.`,
    },
    {
      id: 'kaspi-sms',
      title: 'Bank "security" SMS',
      phish: true,
      content: `Kaspi: unauthorized login attempt detected. If it was not you, confirm your identity immediately and enter your one-time code: http://kaspi-kz-secure.top/auth`,
    },
    {
      id: 'ceo-fraud',
      title: 'Request from the "director"',
      phish: true,
      content: `From: "Director Office" <director.office.urgent@gmail.com>
Subject: quick favour

Are you at your desk? I need you to buy 5 Apple gift cards for a client right away, I'm in a meeting and can't call. Keep this confidential, I'll pay you back today. Send me the codes asap.`,
    },
    {
      id: 'ru-bank-call',
      title: 'Звонок из «службы безопасности» (SMS)',
      phish: true,
      content: `Служба безопасности Сбербанка: на ваше имя оформлен кредит на 850 000 тг. Если это были не вы, срочно позвоните по номеру +7 (700) 123-45-67 и продиктуйте код из СМС для отмены. Не говорите родственникам, это может помешать проверке.`,
    },
    {
      id: 'kaspi-code-legit',
      title: 'Kaspi login code',
      phish: false,
      content: `Kaspi.kz: Код для входа 4821. Никому не сообщайте его, даже сотрудникам банка.`,
    },
    {
      id: 'egov-form',
      title: 'eGov "benefit payment" with a form',
      phish: true,
      content: `From: "eGov.kz" <noreply@egov-kz-gov.online>
Subject: Вам одобрена выплата 42 500 тг
Content-Type: text/html; charset=utf-8

<p>Уважаемый пользователь!</p>
<p>Вам положена компенсация. Для получения введите данные карты в течение 24 часов.</p>
<form action="https://egov-kz-gov.online/pay.php" method="post">
  Номер карты: <input name="card"> CVV: <input name="cvv" type="password">
  <button>Получить выплату</button>
</form>`,
    },
    {
      id: 'netlify-wallet',
      title: 'MetaMask wallet "verification"',
      phish: true,
      content: `Your MetaMask wallet will be suspended due to KYC regulations. Verify your wallet within 24 hours by entering your secret recovery phrase here:
https://metamask-kyc-verify.netlify.app/restore`,
    },
  ];
  if (typeof module !== 'undefined' && module.exports) module.exports = SAMPLES;
  else root.PHISHLENS_SAMPLES = SAMPLES;
})(typeof window !== 'undefined' ? window : globalThis);
