import type { LexResponseLanguage } from "./lex-chat";

export type SpoilerChoice = "allow" | "avoid" | "none";

const ENDING_OR_FUTURE_RE =
  /(?:\b(?:how\s+does\s+(?:it|the\s+(?:book|story|novel))\s+end|what\s+(?:happens?|is\s+going\s+to\s+happen)\s+(?:at\s+the\s+end|in\s+the\s+end|later|next|in\s+later\s+chapters?|after\s+this)|(?:the\s+)?ending\b|final\s+chapter|last\s+chapter|at\s+the\s+end\s+of\s+the\s+(?:book|story|novel)|who\s+(?:dies|wins|survives)\s+(?:at\s+the\s+end|in\s+the\s+end)|spoiler\w*|does\s+.+\s+(?:die|survive|win|get\s+home|escape|marry)\s*(?:at\s+the\s+end|later|eventually)?)\b|(?:结局|结尾|最后怎样|最后怎么样|最后怎么了|后面发生什么|接下来发生什么|怎么结束|大结局|剧透|結局|結尾|最後怎樣|最後怎麼樣|最後怎麼了|後面發生什麼|接下來發生什麼|怎麼結束|劇透)|\b(?:c[oó]mo\s+termina|qu[eé]\s+pasa\s+(?:despu[eé]s|al\s+final|m[aá]s\s+adelante)|el\s+final\b|[uú]ltimo\s+cap[ií]tulo|al\s+final\s+del\s+(?:libro|cuento|novela)|destripe)\b|\b(?:comment\s+(?:se\s+termine|finit|(?:ça|cela|le\s+livre|l['’]histoire)\s+(?:se\s+)?termine)|la\s+fin\s+du\s+livre|dernier\s+chapitre|divulg[âa]ch\w*)\b|\b(?:wie\s+endet\s+(?:das\s+buch|die\s+geschichte|es)|das\s+ende\s+des\s+buches|letztes?\s+kapitel)\b|\b(?:como\s+termina\s+o\s+livro|o\s+final\s+do\s+livro|[uú]ltimo\s+cap[ií]tulo)\b|\b(?:come\s+finisce\s+il\s+libro|il\s+finale|ultimo\s+capitolo)\b|(?:結末|最後はどうなる|ネタバレ|最終章)|(?:결말|마지막에\s*어떻게|어떻게\s*끝나|스포일러|마지막\s*장)|(?:كيف\s+تنتهي\s+(?:القصة|الرواية|الكتاب)|النهاية|حرق\s+الأحداث)|(?:अंत\s+कैसे\s+होता\s+है|किताब\s+का\s+अंत|कहानी\s+कैसे\s+खत्म|स्पॉइलर)|(?:чем\s+(?:всё\s+)?заканчивается|конец\s+книги|последняя\s+глава|спойлер))/i;

const EXPLICIT_INLINE_ALLOW_SPOILER_RE =
  /(?:\b(?:spoilers?\s+(?:are\s+)?(?:ok|okay|fine|allowed)|i\s+don'?t\s+mind\s+spoilers?|go\s+ahead\s+and\s+spoil|you\s+can\s+spoil|with\s+spoilers?)\b|(?:可以剧透|没关系剧透|剧透没关系|可以劇透|沒關係劇透|劇透沒關係)|\b(?:con\s+spoilers?|no\s+me\s+importan?\s+(?:los\s+)?spoilers?|puedes\s+(?:dar\s+)?spoilers?|avec\s+spoilers?|mit\s+spoilern?|com\s+spoilers?|con\s+spoiler)\b|ネタバレ(?:ok|いいよ|あり)|스포일러\s*(?:괜찮아요|가능)|(?:можно\s+со?\s+спойлер))/i;

const EXPLICIT_INLINE_NO_SPOILER_RE =
  /(?:\b(?:no\s+spoilers?|without\s+spoilers?|don'?t\s+spoil|avoid\s+spoilers?|sans\s+spoilers?|pas\s+de\s+spoilers?|ohne\s+spoiler|keine\s+spoiler|sem\s+spoilers?|senza\s+spoiler)\b|(?:不要剧透|别剧透|不剧透|不要劇透|別劇透|不劇透|ネタバレなし|ネタバレしないで|스포일러\s*(?:없이|하지\s*마)|بدون\s+حرق|बिना\s+स्पॉइलर|без\s+спойлеров))/i;

const AFFIRMATIVE_REPLY_RE =
  /^\s*(?:yes|yeah|yep|yup|sure|ok|okay|please|go\s+ahead|tell\s+me|spoil\s+it|i\s+want\s+(?:a\s+)?spoilers?|yes\s*,?\s*(?:please|go\s+ahead|spoil\s+it|tell\s+me|spoilers?\s+(?:are\s+)?(?:ok|fine))|好的?|可以|行|要|要的|想听|想聽|说吧|說吧|告诉我|告訴我|剧透吧|劇透吧|没关系|沒關係|s[ií]|claro|vale|por\s+favor|cu[eé]ntame(?:lo)?|dime(?:\s+el\s+final)?|adelante|s[ií]\s*,?\s*(?:quiero|por\s+favor|dime|cu[eé]ntame(?:lo)?)|oui|d'accord|vas-y|ja|gerne|sim|pode\s+contar|sì|raccontamelo|はい|お願いします|いいよ|네|알려\s*주세요|نعم|أخبرني|हाँ|बता\s+दो|да|расскажи)[\s!.,?！。，？।]*$/i;

const DECLINE_REPLY_RE =
  /^\s*(?:no|nope|nah|no\s+thanks|no\s+spoilers?|don'?t\s+spoil(?:\s+it)?|skip|never\s+mind|i\s+(?:don'?t\s+want|prefer\s+no)\s+spoilers?|i'?d\s+rather\s+not|not\s+yet|不用了?|不要|别|別|别剧透|別劇透|不要剧透|不要劇透|不想听|不想聽|先不说|先不說|还是算了|還是算了|no\s+gracias|no\s+quiero\s+spoilers?|prefiero\s+no\s+saber|sin\s+spoilers?|todav[ií]a\s+no|mejor\s+no|non|non\s+merci|nein|nicht\s+jetzt|n[aã]o|melhor\s+n[aã]o|no\s+grazie|いいえ|やめておく|아니요|괜찮아요|لا|بدون\s+حرق|नहीं|अभी\s+नहीं|нет|не\s+надо)[\s!.,?！。，？।]*$/i;

/**
 * Checks whether a question asks about future events, endings, or later chapters.
 */
export function asksForFutureInfo(query: string): boolean {
  return ENDING_OR_FUTURE_RE.test(query);
}

/**
 * Detects whether a student explicitly allowed or declined spoilers — either inline
 * or in response to Lex's previous spoiler check question.
 */
export function detectSpoilerChoice(
  lastMessage: string,
  previousAssistantMessage?: string | undefined,
): SpoilerChoice {
  const trimmed = lastMessage.trim();

  if (EXPLICIT_INLINE_NO_SPOILER_RE.test(trimmed)) return "avoid";
  if (EXPLICIT_INLINE_ALLOW_SPOILER_RE.test(trimmed)) return "allow";

  const askedAboutSpoilers = Boolean(
    previousAssistantMessage &&
    /(?:spoiler|spoilers|later\s+(?:chapter|part)|剧透|劇透|后面的章节|後面的章節|后面的内容|後面的內容|destripe|m[aá]s\s+adelante|cap[ií]tulos?\s+posteriores|divulg[âa]ch|suite\s+de|chapitres?\s+suivants?|späteren|cap[ií]tulos\s+mais\s+adiante|parti\s+successive|capitoli\s+successivi|ネタバレ|스포일러|حرق|आगे\s+के\s+अध्याय|स्पॉइलर|спойлер)/i.test(
      previousAssistantMessage,
    ),
  );

  if (askedAboutSpoilers) {
    if (AFFIRMATIVE_REPLY_RE.test(trimmed)) return "allow";
    if (DECLINE_REPLY_RE.test(trimmed)) return "avoid";
    if (
      /\b(?:yes|sure|go\s+ahead|spoil\s+it|tell\s+me\s+anyway|oui|ja|sim|sì|да)\b|可以剧透|可以劇透|剧透吧|劇透吧|\bs[ií]\s+(?:cu[eé]ntame|dime|por\s+favor)\b|教えて|알려\s*줘|أخبرني/i.test(
        trimmed,
      ) &&
      !DECLINE_REPLY_RE.test(trimmed)
    ) {
      return "allow";
    }
    if (
      /\b(?:no\s+spoiler|don'?t\s+spoil|rather\s+not|keep\s+reading|sans\s+spoiler|ohne\s+spoiler|sem\s+spoiler|senza\s+spoiler|без\s+спойлеров)\b|不要剧透|不要劇透|别剧透|別劇透|no\s+quiero|ネタバレなし|스포일러\s*없이|بدون\s+حرق|बिना\s+स्पॉइलर/i.test(
        trimmed,
      )
    ) {
      return "avoid";
    }
  }

  return "none";
}

/**
 * Builds a warm, localized spoiler-check prompt asking the student before revealing later chapters.
 */
export function buildSpoilerCheckReply(
  lang: LexResponseLanguage,
  opts: {
    bookTitle?: string | undefined;
    currentPage?: number | undefined;
    futureChapter?: string | undefined;
    futurePage?: number | undefined;
  },
): string {
  const title = opts.bookTitle?.trim();
  const futureSpot =
    opts.futureChapter && opts.futurePage
      ? `${opts.futureChapter} (p. ${opts.futurePage})`
      : opts.futureChapter
        ? opts.futureChapter
        : opts.futurePage
          ? `p. ${opts.futurePage}`
          : undefined;
  const page = opts.currentPage;

  switch (lang) {
    case "zh-CN":
      return `这个问题会涉及${title ? `《${title}》` : "这本书"}后面还没读到的情节${futureSpot ? `（大约在 ${futureSpot}）` : ""}。${page ? `你目前读到第 ${page} 页，` : ""}你希望我先剧透给你，还是先只聊聊你已经读过的部分？`;
    case "zh-TW":
      return `這個問題會涉及${title ? `《${title}》` : "這本書"}後面還沒讀到的情節${futureSpot ? `（大約在 ${futureSpot}）` : ""}。${page ? `你目前讀到第 ${page} 頁，` : ""}你希望我先劇透給你，還是先只聊聊你已經讀過的部分？`;
    case "es":
      return `Esa pregunta adelanta partes más avanzadas de ${title ? `“${title}”` : "este libro"}${futureSpot ? ` (alrededor de ${futureSpot})` : ""}. Como ${page ? `vas en la página ${page}, y ` : ""}todavía no llegas allí, ¿prefieres que te cuente spoilers o que sigamos explorando solo lo que ya has leído?`;
    case "fr":
      return `Cette question aborde la suite de ${title ? `« ${title} »` : "ce livre"}${futureSpot ? ` (vers ${futureSpot})` : ""}, au-delà de ta progression${page ? ` (page ${page})` : ""}. Préfères-tu des spoilers ou rester uniquement sur ce que tu as déjà lu ?`;
    case "de":
      return `Diese Frage betrifft spätere Stellen in ${title ? `„${title}“` : "diesem Buch"}${futureSpot ? ` (etwa bei ${futureSpot})` : ""}, hinter deiner aktuellen Seite${page ? ` (${page})` : ""}. Möchtest du Spoiler hören oder lieber nur über das bisher Gelesene sprechen?`;
    case "pt":
      return `Essa pergunta aborda partes mais adiante de ${title ? `“${title}”` : "este livro"}${futureSpot ? ` (por volta de ${futureSpot})` : ""}. Como você ${page ? `está na página ${page} e ` : ""}ainda não chegou lá, prefere receber spoilers ou ficar só no que já leu?`;
    case "it":
      return `Questa domanda riguarda parti successive di ${title ? `«${title}»` : "questo libro"}${futureSpot ? ` (intorno a ${futureSpot})` : ""}, oltre il punto in cui ti trovi${page ? ` (pagina ${page})` : ""}. Preferisci degli spoiler o restare solo su ciò che hai già letto?`;
    case "ja":
      return `その質問は${title ? `『${title}』` : "この本"}のまだ読んでいない先の内容${futureSpot ? `（${futureSpot}付近）` : ""}に関わります。${page ? `いま ${page} ページ目ですが、` : ""}ネタバレありで答えてもいいですか？それとも今までに読んだ範囲だけでお話ししますか？`;
    case "ko":
      return `그 질문은 ${title ? `《${title}》` : "이 책"}의 아직 읽지 않은 뒤쪽 내용${futureSpot ? `(${futureSpot} 부근)` : ""}과 관련이 있어요. ${page ? `지금 ${page}쪽을 읽고 계신데, ` : ""}스포일러가 포함되어도 괜찮을까요? 아니면 지금까지 읽은 내용만 같이 이야기할까요?`;
    case "ar":
      return `هذا السؤال يتطرق إلى أحداث لاحقة من ${title ? `«${title}»` : "هذا الكتاب"}${futureSpot ? ` (قرابة ${futureSpot})` : ""} بعد موضع قراءتك الحالي${page ? ` (صفحة ${page})` : ""}. هل تفضل أن أخبرك مع حرق للأحداث (spoilers)، أم نكتفي بما قرأته حتى الآن؟`;
    case "hi":
      return `यह सवाल ${title ? `“${title}”` : "इस किताब"} के आगे के अध्यायों${futureSpot ? ` (${futureSpot} के आसपास)` : ""} से जुड़ा है, जो आप अभी तक नहीं पढ़े हैं${page ? ` (वर्तमान पृष्ठ ${page})` : ""}। क्या आप स्पॉइलर के साथ जवाब चाहते हैं, या केवल अब तक पढ़े गए हिस्से पर ही बात करें?`;
    case "ru":
      return `Этот вопрос касается более поздних частей ${title ? `«${title}»` : "этой книги"}${futureSpot ? ` (примерно ${futureSpot})` : ""}, дальше твоей текущей страницы${page ? ` (${page})` : ""}. Хочешь услышать ответ со спойлерами или останемся только в пределах прочитанного?`;
    default:
      return `That question touches on later parts of ${title ? `“${title}”` : "this book"} (${page ? `past your current spot on page ${page}` : "ahead of where you are reading"}${futureSpot ? ` around ${futureSpot}` : ""}). Would you like me to share spoilers, or would you prefer to explore only what you’ve read so far?`;
  }
}

/**
 * Builds a warm, localized acknowledgment when a student declines spoilers.
 */
export function buildNoSpoilerAckReply(
  lang: LexResponseLanguage,
  opts: { bookTitle?: string | undefined; currentPage?: number | undefined },
): string {
  const title = opts.bookTitle?.trim();
  const page = opts.currentPage;

  switch (lang) {
    case "zh-CN":
      return `没问题，我绝不剧透！我们可以先围绕你在${title ? `《${title}》` : "这本书"}里已经读到的内容${page ? `（目前在第 ${page} 页）` : ""}一起探讨。你对眼前的哪个人物、场景或词语最感兴趣？`;
    case "zh-TW":
      return `沒問題，我絕不劇透！我們可以先圍繞你在${title ? `《${title}》` : "這本書"}裡已經讀到的內容${page ? `（目前在第 ${page} 頁）` : ""}一起探討。你對眼前的哪個人物、場景或詞語最感興趣？`;
    case "es":
      return `¡Perfecto, cero spoilers! Nos quedaremos solo con lo que ya has leído de ${title ? `“${title}”` : "este libro"}${page ? ` (hasta la página ${page})` : ""}. ¿Hay algún personaje, escena o palabra curiosa que quieras explorar?`;
    case "fr":
      return `Parfait, zéro spoiler ! On reste uniquement sur ce que tu as déjà lu dans ${title ? `« ${title} »` : "ce livre"}${page ? ` (jusqu’à la page ${page})` : ""}. Y a-t-il un personnage, une scène ou un mot qui t’intrigue ?`;
    case "de":
      return `Alles klar, keine Spoiler! Wir bleiben genau bei dem, was du in ${title ? `„${title}“` : "diesem Buch"}${page ? ` bis Seite ${page}` : ""} schon gelesen hast. Gibt es eine Figur, eine Szene oder ein Wort, das wir uns anschauen sollen?`;
    case "pt":
      return `Perfeito, zero spoilers! Vamos ficar apenas no que você já leu de ${title ? `“${title}”` : "este livro"}${page ? ` (até a página ${page})` : ""}. Há algum personagem, cena ou palavra curiosa que queira explorar?`;
    case "it":
      return `Perfetto, niente spoiler! Restiamo solo su ciò che hai già letto di ${title ? `«${title}»` : "questo libro"}${page ? ` (fino a pagina ${page})` : ""}. C’è un personaggio, una scena o una parola curiosa che vuoi esplorare?`;
    case "ja":
      return `わかりました、ネタバレなしでいきます！${title ? `『${title}』` : "この本"}の今までに読んだ範囲${page ? `（${page}ページまで）` : ""}だけで一緒に楽しみましょう。気になる登場人物や場面、言葉はありますか？`;
    case "ko":
      return `좋아요, 스포일러 없이 갈게요! ${title ? `《${title}》` : "이 책"}에서 지금까지 읽으신 부분${page ? `(${page}쪽까지)` : ""}만 함께 살펴봐요. 궁금한 인물이나 장면, 단어가 있나요?`;
    case "ar":
      return `رائع، بدون أي حرق للأحداث! سنلتزم تمامًا بما قرأته حتى الآن في ${title ? `«${title}»` : "هذا الكتاب"}${page ? ` (حتى الصفحة ${page})` : ""}. هل هناك شخصية أو مشهد أو كلمة تود استكشافها؟`;
    case "hi":
      return `बहुत बढ़िया, बिल्कुल स्पॉइलर नहीं! हम सिर्फ़ ${title ? `“${title}”` : "इस किताब"} के अब तक पढ़े गए हिस्से${page ? ` (पृष्ठ ${page} तक)` : ""} पर ही बात करेंगे। क्या कोई पात्र, दृश्य या शब्द है जिसे आप समझना चाहते हैं?`;
    case "ru":
      return `Отлично, без спойлеров! Останемся строго в пределах того, что ты уже прочитал(а) в ${title ? `«${title}»` : "этой книге"}${page ? ` (до страницы ${page})` : ""}. Какой персонаж, сцена или слово тебе интересны?`;
    default:
      return `Sounds great — no spoilers! We’ll stick strictly to what you’ve read so far in ${title ? `“${title}”` : "this book"}${page ? ` up through page ${page}` : ""}. Is there a character, scene, or tricky word from this part that you’d like to explore?`;
  }
}
