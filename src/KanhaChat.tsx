import { useMemo, useState } from 'react';

type Props = { role?: string | null };
type FAQ = { question: string; answer: string; roles: string[]; keywords: string[] };

const faqs: FAQ[] = [
  { question: 'Lunch subscription कैसे लें?', answer: 'Customer Account में Login/Register करें। Dashboard में Lunch Plan देखें, बच्चे की जानकारी और डिलीवरी पता भरें, फिर उपलब्ध Weekly या Monthly Plan चुनें। Payment निर्देशों के अनुसार UTR और भुगतान का स्क्रीनशॉट जमा करें। Admin Verification के बाद Subscription सक्रिय होगा।', roles: ['guest','customer'], keywords: ['lunch','लंच','टिफिन','subscription','सब्सक्रिप्शन','apply','अप्लाई'] },
  { question: 'Breakfast subscription कैसे लें?', answer: 'Customer Dashboard में Breakfast Plan/Breakfast Members वाला सेक्शन खोलें। बच्चे की जानकारी और पता जाँचें, उपलब्ध Breakfast Plan चुनें और भुगतान की जानकारी जमा करें। Plan की उपलब्धता Admin से भी पुष्टि कर सकते हैं।', roles: ['guest','customer'], keywords: ['breakfast','ब्रेकफास्ट','नाश्ता'] },
  { question: 'बच्चे का फॉर्म कहाँ भरें?', answer: 'Customer Dashboard → Customer Profile और बच्चों की जानकारी → “नया बच्चा जोड़ें” दबाएँ। फॉर्म उसी बटन के नीचे खुलेगा। बच्चे का नाम और Age Group जरूरी हैं; बाकी जानकारी उपलब्ध हो तो भरें और Save करें।', roles: ['customer'], keywords: ['बच्चा','बच्चे','child','फॉर्म','form','नाम','age'] },
  { question: 'Subscription Plan और Payment कैसे चुनें?', answer: 'Dashboard में Plans और Payment सेक्शन देखें। अपनी जरूरत के अनुसार उपलब्ध Plan चुनें। भुगतान के बाद UTR, राशि और Screenshot जमा करें। Payment की पुष्टि Admin करता है; पुष्टि से पहले भुगतान को Verified न मानें।', roles: ['guest','customer'], keywords: ['plan','प्लान','payment','पेमेंट','utr','राशि','screenshot'] },
  { question: 'अपना Order और Delivery कैसे देखें?', answer: 'Customer Dashboard में Order History और उपलब्ध Delivery/Tracking सेक्शन खोलें। वहाँ दिखाई देने वाली Order Status और Delivery जानकारी देखें। Rider की निजी Live GPS जानकारी Customer को उपलब्ध नहीं होती।', roles: ['customer'], keywords: ['order','ऑर्डर','delivery','डिलीवरी','tracking','ट्रैक'] },
  { question: 'Kitchen में नए Orders कहाँ दिखेंगे?', answer: 'Kitchen Dashboard खोलें। आज के Orders, Service Slot, तैयारी और Packing Status के अनुसार सूची देखें। हर Order की Child Details, Food Instructions और Allergy जानकारी को ध्यान से पढ़ें।', roles: ['kitchen'], keywords: ['kitchen','किचन','order','ऑर्डर','तैयारी','packing','एलर्जी','allergy'] },
  { question: 'Rider को Customer का Address कहाँ मिलेगा?', answer: 'Rider Dashboard → Assigned Deliveries में अपना Assigned Order खोलें। उपलब्ध Customer Address और Delivery Instructions वहीं दिखेंगे। यदि पता अधूरा है तो Delivery आगे बढ़ाने से पहले Admin से संपर्क करें।', roles: ['rider'], keywords: ['rider','राइडर','address','पता','customer','डिलीवरी'] },
  { question: 'Delivery OTP कैसे पूरा करें?', answer: 'Assigned Delivery खोलें, Customer से Delivery OTP लें और Rider Dashboard के OTP सेक्शन में दर्ज करें। OTP सफलतापूर्वक Verify होने के बाद ही Delivery Complete करें। OTP किसी अन्य व्यक्ति से साझा न करें।', roles: ['rider'], keywords: ['otp','ओटीपी','verify','डिलीवरी पूरी','complete'] },
  { question: 'Admin में Payment और Customer कैसे देखें?', answer: 'Admin Dashboard में Payments, Customers, Subscriptions, Delivery Orders, Invoices और Notifications के संबंधित सेक्शन खोलें। किसी Payment को Verify करने से पहले UTR, राशि और Screenshot मिलाएँ।', roles: ['admin'], keywords: ['admin','एडमिन','payment','customer','invoice','रिपोर्ट'] },
  { question: 'छुट्टी या Subscription Pause कैसे करें?', answer: 'Customer Dashboard में Vacation Request सेक्शन उपलब्ध हो तो वहाँ अनुरोध जमा करें। अनुरोध Admin की नीति और स्वीकृति के अनुसार लागू होगा। ऐप में दिखी पुष्टि को ही अंतिम मानें।', roles: ['customer'], keywords: ['holiday','छुट्टी','pause','रोक','vacation'] },
];

export default function KanhaChat({ role = 'guest' }: Props) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [answer, setAnswer] = useState('नमस्ते! मैं Kanha हूँ। KANHA BITES के Plans, बच्चे का Form, Payment, Kitchen और Delivery से जुड़े सवाल पूछें।');
  const [lastQuestion, setLastQuestion] = useState('');
  const visibleFaqs = useMemo(() => faqs.filter((item) => item.roles.includes(role || 'guest')), [role]);

  function ask(value: string) {
    const clean = value.trim();
    if (!clean) return;
    setLastQuestion(clean);
    const normalized = clean.toLowerCase();
    const match = visibleFaqs
      .map((item) => ({ item, score: item.keywords.reduce((score, word) => score + (normalized.includes(word) ? 1 : 0), 0) }))
      .sort((a, b) => b.score - a.score)[0];
    if (match && match.score > 0) {
      setAnswer(match.item.answer);
    } else {
      setAnswer('इस सवाल का पक्का उत्तर अभी मेरी FAQ जानकारी में नहीं है। कृपया Dashboard के Support सेक्शन से Admin/Support टीम से संपर्क करें। मैं अनुमान लगाकर गलत जानकारी नहीं दूँगा।');
    }
    setQuery('');
  }

  return (
    <div className="kanha-chat-widget">
      {open && (
        <section className="kanha-chat-panel" aria-label="Chat with Kanha" aria-live="polite">
          <header className="kanha-chat-header">
            <div><strong>Chat with Kanha</strong><small> KANHA BITES सहायता</small></div>
            <button type="button" className="kanha-chat-close" onClick={() => setOpen(false)} aria-label="चैट बंद करें">×</button>
          </header>
          <div className="kanha-chat-body">
            <p className="kanha-chat-bubble">{answer}</p>
            {lastQuestion && <small className="kanha-chat-last">आपका सवाल: {lastQuestion}</small>}
            <strong className="kanha-chat-suggest-title">आम सवाल</strong>
            {visibleFaqs.slice(0, 6).map((item) => (
              <button className="kanha-chat-suggestion" type="button" key={item.question} onClick={() => ask(item.question)}>{item.question}</button>
            ))}
          </div>
          <form className="kanha-chat-input" onSubmit={(event) => { event.preventDefault(); ask(query); }}>
            <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="अपना सवाल लिखें..." aria-label="अपना सवाल लिखें" />
            <button type="submit" disabled={!query.trim()}>पूछें</button>
          </form>
          <small className="kanha-chat-disclaimer">यह FAQ सहायता है, लाइव AI एजेंट नहीं।</small>
        </section>
      )}
      <button className="kanha-chat-launcher" type="button" onClick={() => setOpen((value) => !value)} aria-expanded={open} aria-label="Chat with Kanha">
        <span aria-hidden="true">✦</span> {open ? 'चैट बंद करें' : 'Chat with Kanha'}
      </button>
    </div>
  );
}
