/* Sample content for the walkthrough and the previews. The teller, the hearts and the voices are made up. */
window.BolboDemo = (() => {
  const text = {
    hi: { title: 'बड़े भाई साहब', by: 'मुंशी प्रेमचंद की कहानी, हमारे शब्दों में। भाग 1, दो मिनट', p: [
      'भाई साहब मुझसे पाँच साल बड़े हैं, लेकिन पढ़ाई में सिर्फ़ तीन {दरजे|क्लास} आगे। वे चौदह साल के हैं, मैं नौ साल का।',
      'वे हरदम पढ़ते रहते हैं। दिमाग़ थक जाए, तो किताब के {हाशियों|पन्ने के किनारे} पर चिड़ियों, कुत्तों, बिल्लियों की तस्वीरें बनाते हैं।',
      'और मैं? एक घंटा भी किताब लेकर बैठना पहाड़ लगता है। मौक़ा मिलते ही हॉस्टल से निकलकर मैदान में। कभी कंकरियाँ उछालता हूँ, कभी काग़ज़ की तितलियाँ उड़ाता हूँ। कमरे में लौटता हूँ, तो हर बार वही सवाल।',
      '“कहाँ थे?”',
      'मेरे पास कोई जवाब नहीं। बस, डाँट शुरू। “उम्र ही गँवानी है, तो घर चले जाओ और मज़े से गुल्ली-डंडा खेलो!”',
      'मैं रोता हूँ। फिर टाइम-टेबिल बनाता हूँ। हर विषय का अपना घंटा। खेल के लिए एक मिनट भी नहीं।',
      'लेकिन टाइम-टेबिल बना लेना एक बात है, उस पर {अमल|उसे सच में करना} करना दूसरी बात। मैदान की वह हरियाली, हवा के हल्के-हल्के झोंके, फ़ुटबॉल की उछल-कूद। पहले ही दिन सब ख़त्म।',
      'तो वे पढ़ते हैं, मैं खेलता हूँ। वे डाँटते हैं, मैं छिपता हूँ।',
      'फिर सालाना इम्तिहान हुआ। नतीजा सुनाया गया।'], last: 'हम दोनों में से एक फ़ेल हो गया।',
      p2: ["भाई साहब फ़ेल हो गए। मैं पास हो गया, और दरजे में प्रथम आया।", "अब वे मुझसे सिर्फ़ दो दरजे आगे हैं। जी चाहता है पूछूँ, “इतना पढ़कर आपको क्या मिला?” पूछता नहीं। पर मेरा सिर थोड़ा ऊँचा हो गया है, और उन्हें दिख रहा है।", "“इतना घमंड मत करो,” वे कहते हैं। “समझ किताबें पढ़ने से नहीं आती, दुनिया देखने से आती है।”", "मैं सुनता हूँ। और खेलता रहता हूँ।", "अगले साल वे जी-जान से पढ़ते हैं। मैं बस नाम भर को। फिर नतीजा सुनाया गया।", "मैं पास। वे फिर फ़ेल।", "वे रो पड़े, और मैं भी रोने लगा।", "अब हमारे बीच सिर्फ़ एक दरजे का फ़र्क़ रह गया है। वे कम डाँटते हैं। और मुझे नया शौक़ लग गया है: पतंग। उनका अदब अब भी करता हूँ, इसलिए उनकी नज़र बचाकर उड़ाता हूँ।", "एक शाम, हॉस्टल से दूर, एक कटी पतंग नीचे आ रही है। लड़कों की भीड़ के साथ मैं भी दौड़ता हूँ। आँखें आसमान पर। और कुछ दिखता ही नहीं।", "और मैं सीधा भाई साहब से टकरा जाता हूँ।"], p3: ["उन्होंने वहीं, बीच सड़क पर, मेरा हाथ पकड़ लिया।", "“इन लड़कों के साथ एक सस्ती-सी पतंग के लिए दौड़ते तुम्हें शर्म नहीं आती? अब तुम मुझसे सिर्फ़ एक दरजा नीचे हो।”", "मैं ज़मीन देखता रहता हूँ।", "“हो सकता है, कल तुम मेरे बराबर आ जाओ,” वे कहते हैं। “लेकिन मैं तुमसे पाँच साल बड़ा हूँ, और यह कोई नहीं बदल सकता। अम्माँ और {दादा|पिताजी} को देखो। शायद उन्होंने वह सब न पढ़ा हो जो हम पढ़ते हैं। पर उन्हें दुनिया का हमसे ज़्यादा तजुरबा है।”", "मेरे पास कहने को कुछ नहीं। वे सही हैं, और मैंने अपने आप को इतना छोटा कभी महसूस नहीं किया।", "फिर उनकी आवाज़ बदल जाती है।", "“मैं पतंग उड़ाने से मना नहीं करता। मेरा भी जी ललचाता है। लेकिन करूँ क्या? ख़ुद बेराह चलूँ, तो तुम्हारी रक्षा कैसे करूँ?”", "मेरी आँखें भर आती हैं। वे मुझे गले लगा लेते हैं।", "तभी एक कटी पतंग हमारे ऊपर से गुज़रती है। डोर नीचे लटक रही है। पीछे-पीछे लड़कों की भीड़।", "भाई साहब लंबे हैं। वे उछलते हैं। डोर पकड़ लेते हैं।", "और बेतहाशा हॉस्टल की ओर दौड़ पड़ते हैं।", "मैं पीछे-पीछे दौड़ रहा हूँ।"], by2: "भाग 2, दो मिनट", by3: "भाग 3, दो मिनट" },
    en: { title: 'Bade Bhai Sahab', by: 'Munshi Premchand’s story, retold by us. Part 1, two minutes', p: [
      'My brother is five years older than me, but only three classes ahead. He is fourteen. I am nine.',
      'He is always studying. When his head gets tired, he draws birds, dogs and cats in the margins of his books.',
      'I can’t sit with a book for an hour. The moment I get a chance, I’m out of the hostel and on the field, throwing pebbles or flying paper butterflies. Then I come back to our room, and he asks the same thing every time.',
      '“Where were you?”',
      'I have no answer. So he begins. “If you want to waste your life like this, go home and play {gulli-danda|a street game with two sticks}!”',
      'I cry. Then I make a timetable. Every subject has its hour. There is no time for play at all.',
      'But making a timetable is one thing, and following it is another. The green field, the soft breeze, the football jumping about. By the first day, it’s over.',
      'So he studies, and I play. He scolds, and I hide.',
      'Then the yearly exams come. The results are read out.'], last: 'One of us has failed.',
      p2: ["He failed. I passed, and I came first in my class.", "Now he is only two classes ahead. I want to ask him, “So what good was all that studying?” I don’t say it. But my head is held a little higher, and he can see it.", "“Don’t be so proud,” he says. “You don’t get sense from reading books. You get it from seeing the world.”", "I listen. And I go on playing.", "The next year he studies as if his life depends on it. I hardly study at all. The results are read out.", "I have passed. He has failed again.", "He starts to cry. I start to cry too.", "Now there is only one class between us. He scolds me less. And I have found something new: kites. I still respect him, so I fly them where he can’t see me.", "One evening, far from the hostel, a cut kite comes drifting down. I run after it with a crowd of boys. My eyes are on the sky. I see nothing else.", "And I run straight into my brother."], p3: ["He grabs my hand, right there in the street.", "“Aren’t you ashamed, running after a cheap kite with these boys? You’re only one class below me now.”", "I look at the ground.", "“You may even catch up with me,” he says. “But I am five years older than you, and nobody can change that. Think of Amma and {Dada|our father}. They may not have read what we read. But they have seen more of the world than we have.”", "I have nothing to say. He is right, and I have never felt so small.", "Then his voice changes.", "“I don’t stop you from flying kites,” he says. “I want to fly them too. But what can I do? If I go off the path myself, how will I look after you?”", "My eyes fill with tears. He puts his arms around me.", "Just then, a cut kite passes over our heads. Its string is hanging down. A crowd of boys is running behind it.", "My brother is tall. He jumps. He catches the string.", "And he runs for the hostel as fast as he can.", "I run behind him."], by2: "Part 2, two minutes", by3: "Part 3, two minutes" }
  };
  const ui = {
    hi: { hello: ['अपनी भाषा चुनिए', 'Choose your language'], demo: ['इस डेमो में आवाज़ नहीं है। बाक़ी सुनाने वाले असली नहीं हैं।', 'This demo has no sound. The other tellers are made up.'],
      read: 'पढ़िए', watch: 'देखिए', me: 'मैं', close: 'बंद कीजिए', part: 'भाग', tellIt: 'अब आप सुनाइए', next: 'फिर क्या हुआ?', other: 'English', hear: 'भाग 2 मीरा से सुनिए', full: 'पूरी कहानी, प्रेमचंद के शब्दों में',
      prompt: 'ऐसे सुनाइए जैसे दोस्त को', start: ['शुरू ऐसे कीजिए: “तो दो भाई थे…”', 'शुरू ऐसे कीजिए: “फिर भैया फ़ेल हो गए…”', 'शुरू ऐसे कीजिए: “बीच सड़क पर हाथ पकड़ लिया…”'], safe: 'आपके पोस्ट करने तक इसे कोई नहीं सुनेगा। भाषा कोई भी, मिली-जुली भी।', talk: 'बोलिए', done: 'हो गया', listening: 'सुन रहे हैं', easy: 'आराम से। रुकना भी ठीक है।', near: 'बात पूरी कर लीजिए',
      ask: ['पढ़ाई के वक़्त आपका मन कहाँ भागता था?', 'बचपन में आपने घरवालों से क्या छिपाया?', 'बचपन में जो आपका ख़याल रखते थे, उनकी कोई एक चीज़?'], type: 'लिखकर बताइए', skip: 'रहने दीजिए', ok: 'ठीक है', ph: 'एक चीज़ काफ़ी है', drawing: 'आपकी बात से चित्र बन रहा है', only: 'सिर्फ़ आपका परिवार सुनेगा',
      video: 'आपका वीडियो', who: 'किसके लिए पोस्ट करें?', all: 'सब', fam: 'सिर्फ़ परिवार', again: 'दोबारा बोलिए', follow: ['फ़ॉलो', 'फ़ॉलो किया'], heart: 'दिल', count: n => `आप और ${n} लोग`, nextVideo: 'अगला वीडियो', feed: 'सुनाई हुई कहानियाँ', turn: 'अब आपकी बारी', all1: 'अभी के लिए बस इतना ही', order: 'जो सबसे ज़्यादा पसंद आए, वही सबसे पहले दिखता है।', startOver: 'शुरू से पढ़िए',
      mine: 'मेरी कहानियाँ', none: 'अभी आपकी कोई कहानी नहीं है।', told: n => `भाग ${n} सुना दिया।`, unposted: n => `भाग ${n} अभी पोस्ट नहीं हुआ।`, liked: n => `मीरा और 3 लोगों को आपका भाग ${n} पसंद आया`, readPart: n => `भाग ${n} पढ़िए`, others: 'औरों से सुनिए',
      famT: 'आपका परिवार', famS: 'यह सिर्फ़ उन्हें दिखेगा जिनके पास लिंक है', send: 'परिवार को भेजिए', from: 'आशा का सवाल', join: 'आप भी बताइए', papa: 'पापा को लिंक से यह दिखेगा', you: 'आप', asha: 'आशा' },
    en: { hello: ['अपनी भाषा चुनिए', 'Choose your language'], demo: ['इस डेमो में आवाज़ नहीं है। बाक़ी सुनाने वाले असली नहीं हैं।', 'This demo has no sound. The other tellers are made up.'],
      read: 'Read', watch: 'Watch', me: 'You', close: 'Close', part: 'Part', tellIt: 'Now you tell it', next: 'Phir kya hua?', other: 'हिन्दी', hear: 'Hear Meera tell Part 2', full: 'The whole story, in Premchand’s words (Hindi)',
      prompt: 'Tell it like you’d tell a friend', start: ['Start with: “So there were these two brothers…”', 'Start with: “So my brother failed…”', 'Start with: “He grabbed my hand, right in the street…”'], safe: 'Nobody hears this until you post it. Mix any languages.', talk: 'Talk', done: 'Done', listening: 'Listening', easy: 'Take your time. Pauses are fine.', near: 'Finish your thought',
      ask: ['What did you do when you should have been studying?', 'What did you hide from your family when you were small?', 'Name one thing that belonged to whoever looked after you'], type: 'Type it', skip: 'Skip', ok: 'OK', ph: 'One thing is enough', drawing: 'Drawing it now', only: 'Only your family will hear this',
      video: 'Your video', who: 'Post it for', all: 'Everyone', fam: 'Only family', again: 'Record it again', follow: ['Follow', 'Following'], heart: 'Heart', count: n => `You and ${n} others`, nextVideo: 'Next video', feed: 'Tellings', turn: 'Your turn', all1: 'That’s all for now', order: 'The most-liked telling comes first.', startOver: 'Read it from the start',
      mine: 'Your stories', none: 'You haven’t told a story yet.', told: n => `Part ${n} is told.`, unposted: n => `Part ${n} isn’t posted yet.`, liked: n => `Meera and 3 others liked your Part ${n}`, readPart: n => `Read Part ${n}`, others: 'Hear others tell it',
      famT: 'Your family', famS: 'Only people with the link can watch', send: 'Send to family', from: 'Asha asks', join: 'Answer too', papa: 'What Papa sees from the link', you: 'You', asha: 'Asha' }
  };

  /* ---- tellings: the lines, and the scenes that go with them ----
     A scene starts at its line. "on" lists the words that bring a puppet in or make it act, in both languages; "by" is the fallback in seconds. */
  const study = { id: 'elder', img: 'brother-study', x: 30, y: 18, h: 62, enter: 'right', voice: 1 }, scold = { id: 'elder', img: 'brother-scold', x: 14, y: 18, h: 62, enter: 'left', voice: 1 }, down = { id: 'boy', img: 'boy-down', x: 62, y: 18, h: 47, enter: 'right', by: .5 }, run = { id: 'boy', img: 'boy-run', x: 22, y: 20, h: 52, enter: 'left', voice: 1 }, sneak = { id: 'boy', img: 'boy-tiptoe', x: 42, y: 18, h: 46, enter: 'right', voice: 1 };
  const ball = (on, kick) => ({ id: 'ball', img: 'football', x: 62, y: 18, h: 14, enter: 'press', on, by: 1.2, acts: [{ act: 'kick', on: kick, by: 2.4 }] }), plan = (on, slip) => ({ id: 'plan', img: 'timetable', x: 5, top: 14, h: 36, enter: 'hang', hang: 1, on, by: 1, acts: slip ? [{ act: 'slip', on: slip, by: 3 }] : [] }), board = { id: 'board', img: 'noticeboard', x: 6, y: 18, h: 49, enter: 'drop', voice: 1, on: ['नतीजा', 'results'], by: .6, acts: [{ act: 'wag', on: ['फ़ेल', 'failed'], by: 2.6 }] }, kite = (x, on) => ({ id: 'kite', img: 'icon-kite', x, top: 14, h: 24, hang: 1, enter: 'hang', on, by: .8, acts: [{ act: 'flutter', by: 2 }] });
  const wag = (on, by) => ({ act: 'wag', on, by }), hop = (on, by) => ({ act: 'hop', on, by }), books = on => ({ id: 'books', img: 'books', x: 3, y: 18, h: 26, enter: 'drop', on, by: 1.4 });
  const T = {
    you1: { lamp: 'haldi',
      hi: ['भैया को देखो। हर वक़्त पढ़ाई!', 'किताब में चिड़िया बनाते हैं, कहते हैं पढ़ रहा हूँ।', 'और छोटा वाला? सीधा मैदान में!', 'कभी फ़ुटबॉल, कभी काग़ज़ की तितली।', 'कमरे में घुसो, और वही सवाल: कहाँ थे?', 'बेचारा, सिर नीचे।', 'फिर उसने टाइम-टेबल बनाया।', 'पहले ही दिन ख़त्म! चुपके से बाहर।', 'और फिर नतीजा आया।', 'दोनों में से एक फ़ेल!'],
      en: ['Look at the big brother. Always studying!', 'He draws birds in his book and calls it work.', 'And the little one? Straight to the field!', 'First football, then paper butterflies.', 'Back in the room, same old line: where were you?', 'Poor thing. Head down.', 'So he makes a timetable.', 'Day one, finished! He sneaks out again.', 'And then the results came.', 'One of them failed!'],
      scenes: [
        { line: 0, actors: [{ ...study, acts: [{ act: 'lean', on: ['किताब', 'draws'], by: 3 }, wag(['कहते', 'calls'], 5)] }, { ...books(['पढ़ाई', 'studying']), acts: [{ act: 'slip', on: ['रहा', 'work'], by: 6 }] }] },
        { line: 2, actors: [{ ...run, acts: [hop(['मैदान', 'field'], 1.6), hop(['तितली', 'butterflies'], 4.4)] }, ball(['फ़ुटबॉल', 'football'], ['काग़ज़', 'then']), { id: 'fly', img: 'butterflies', x: 56, top: 13, h: 19, enter: 'press', on: ['काग़ज़', 'paper'], by: 3.4, acts: [{ act: 'flutter', by: 4.4 }] }] },
        { line: 4, actors: [{ ...scold, acts: [wag(['कहाँ', 'where'], 2.4), { act: 'lean', on: ['बेचारा', 'poor'], by: 4 }] }, { ...down, acts: [{ act: 'droop', on: ['सिर', 'head'], by: 4 }] }] },
        { line: 6, actors: [plan(['टाइम', 'timetable'], ['ख़त्म', 'finished']), { ...sneak, acts: [{ act: 'creep', on: ['चुपके', 'sneaks'], by: 4 }] }] },
        { line: 8, actors: [board] }] },
    you2: { lamp: 'haldi',
      hi: ['भैया फ़ेल हो गए। और छोटा? अव्वल!', 'अब बस दो क्लास का फ़र्क़ है।', 'भैया बोले: इतना घमंड मत करो।', 'छोटे ने सुना, और खेलने भागा।', 'फिर उसे लगा पतंग का शौक़।', 'एक शाम, कटी पतंग के पीछे दौड़ा…', 'और सीधा भैया से टकराया!'],
      en: ['Big brother failed. The little one? First in class!', 'Now they’re only two classes apart.', 'He says: don’t be so proud.', 'The little one listened. And ran out to play.', 'Then he found something new: kites.', 'One evening he chased a cut kite…', '…and ran straight into his brother!'],
      scenes: [
        { line: 0, actors: [{ ...run, acts: [hop(['अव्वल', 'first'], 2)] }] },
        { line: 1, actors: [{ ...scold, acts: [wag(['घमंड', 'proud'], 3)] }, { id: 'boy', img: 'boy', x: 62, y: 18, h: 47, enter: 'right', by: .5 }] },
        { line: 3, actors: [{ ...run, x: 18, acts: [hop(['खेलने', 'ran'], 1.4)] }, ball(['खेलने', 'ran'], [])] },
        { line: 4, actors: [{ id: 'boy', img: 'boy', x: 12, y: 18, h: 47, enter: 'left', voice: 1, acts: [hop(['शौक़', 'kites'], 1.8)] }, kite(52, ['पतंग', 'new'])] },
        { line: 5, actors: [{ ...run, x: 6 }, kite(56, ['कटी', 'cut'])] },
        { line: 6, actors: [{ ...scold, x: 42, enter: 'right', acts: [wag(['टकराया', 'brother'], 1.4)] }, { ...run, x: 0, voice: 0, h: 44 }] }] },
    you3: { lamp: 'haldi',
      hi: ['भैया ने बीच सड़क पर हाथ पकड़ लिया।', 'बोले: शर्म नहीं आती?', 'फिर धीरे से: पतंग तो मुझे भी पसंद है।', 'तभी ऊपर से एक कटी पतंग गुज़री।', 'भैया उछले, डोर पकड़ी, और भागे!', 'और छोटा पीछे-पीछे।'],
      en: ['He grabs his hand, right in the street.', 'He says: aren’t you ashamed?', 'Then, softly: I like kites too.', 'Just then a cut kite passes overhead.', 'He jumps, catches the string, and runs!', 'And the little one runs behind.'],
      scenes: [
        { line: 0, actors: [{ ...scold, acts: [wag(['शर्म', 'ashamed'], 2.6)] }, down] },
        { line: 2, actors: [{ id: 'elder', img: 'brother', x: 14, y: 18, h: 62, enter: 'left', voice: 1, acts: [{ act: 'lean', on: ['मुझे', 'like'], by: 1.6 }] }, { id: 'boy', img: 'boy', x: 62, y: 18, h: 47, enter: 'right', by: .4 }] },
        { line: 3, actors: [{ id: 'elder', img: 'brother', x: 10, y: 18, h: 62, enter: 'left', voice: 1, acts: [hop(['उछले', 'jumps'], 3)] }, { ...kite(50, ['कटी', 'cut']), acts: [{ act: 'flutter', on: ['गुज़री', 'passes'], by: 2 }] }] },
        { line: 5, actors: [{ ...run, acts: [hop(['पीछे', 'behind'], 1.2)] }] }] },
    meera1: { lamp: 'monsoon', own: 'icon-cricket',
      hi: ['दो भाई, एक कमरा।', 'छोटे ने टाइम-टेबल बनाया। पढ़ाई, पढ़ाई, पढ़ाई। खेल? ज़ीरो!', 'अगली सुबह? फ़ुटबॉल!', 'दरवाज़े पर भैया: कहाँ थे?', 'फिर नतीजा आया। एक फ़ेल!'],
      en: ['Two brothers, one room.', 'The little one makes a timetable. Study, study, study. Play? Zero!', 'Next morning? Football!', 'Big brother at the door: where were you?', 'Then the results. One of them failed!'],
      scenes: [
        { line: 0, actors: [{ id: 'elder', img: 'brother', x: 16, y: 18, h: 62, enter: 'left', voice: 1 }, { id: 'boy', img: 'boy', x: 60, y: 18, h: 47, enter: 'right', by: .35 }] },
        { line: 1, actors: [plan(['टाइम', 'timetable'], ['ज़ीरो', 'zero']), { ...sneak, img: 'boy', x: 56, acts: [hop(['खेल', 'play'], 3.4)] }] },
        { line: 2, actors: [{ ...run, acts: [hop(['फ़ुटबॉल', 'football'], 1)] }, ball(['फ़ुटबॉल', 'football'], [])] },
        { line: 3, actors: [{ ...scold, acts: [wag(['कहाँ', 'where'], 1.6)] }, down] },
        { line: 4, actors: [board] }] },
    meera2: { lamp: 'monsoon', own: 'icon-kite',
      hi: ['नतीजा: बड़ा भाई फ़ेल, छोटा अव्वल!', 'फिर भी डाँट वही: घमंड मत करो!', 'छोटे को क्या? उसे तो पतंग मिल गई।', 'कटी पतंग के पीछे, आँखें आसमान पर…', 'और सामने कौन? भैया!'],
      en: ['The results: big brother failed, little one came first!', 'Still the same scolding: don’t be so proud!', 'Does he care? He has found kites.', 'He runs after a cut kite, eyes on the sky…', 'And who’s in the way? Big brother!'],
      scenes: [
        { line: 0, actors: [board] }, { line: 1, actors: [{ ...scold, acts: [wag(['घमंड', 'proud'], 1.8)] }, { id: 'boy', img: 'boy', x: 62, y: 18, h: 47, enter: 'right', by: .4 }] },
        { line: 2, actors: [{ id: 'boy', img: 'boy', x: 12, y: 18, h: 47, enter: 'left', voice: 1, acts: [hop(['पतंग', 'kites'], 2)] }, kite(52, ['पतंग', 'found'])] },
        { line: 3, actors: [{ ...run, x: 6 }, kite(56, ['कटी', 'cut'])] },
        { line: 4, actors: [{ ...scold, x: 42, enter: 'right', acts: [wag(['भैया', 'brother'], 1.4)] }, { ...run, x: 0, voice: 0, h: 44 }] }] },
    rohan1: { lamp: 'guava', own: 'icon-kite',
      hi: ['मेरे घर में भी एक बड़े भाई साहब हैं।', 'दिन भर एक ही बात: पढ़ लो, पढ़ लो!', 'और हम? सीधा छत पर!', 'इस कहानी में भी वही हुआ।', 'टाइम-टेबल बना, और पहले ही दिन ख़त्म।', 'फिर नतीजा आया, और एक फ़ेल!'],
      en: ['We have a big brother like that at home too.', 'All day long: study, study!', 'And us? Straight to the roof!', 'Same thing in this story.', 'A timetable is made. Day one, finished.', 'Then came the results. And one failed!'],
      scenes: [
        { line: 0, actors: [{ ...scold, x: 40, enter: 'right', acts: [wag(['पढ़', 'study'], 3)] }, books(['पढ़', 'study'])] },
        { line: 2, actors: [{ ...run, acts: [hop(['छत', 'roof'], 1.4)] }] },
        { line: 4, actors: [plan(['टाइम', 'timetable'], ['ख़त्म', 'finished']), { ...sneak, acts: [{ act: 'creep', on: ['पहले', 'one'], by: 2.4 }] }] },
        { line: 5, actors: [board] }] },
    suresh1: { lamp: 'haldi', own: 'icon-comic',
      hi: ['मैं भी घर में सबसे बड़ा हूँ। तो सुनिए भैया की तरफ़ से।', 'बेचारा दिन-रात किताबों में डूबा रहता है।', 'और छोटा? बाहर फ़ुटबॉल चल रही है।', 'किसी को तो पूछना पड़ेगा: कहाँ थे?', 'फिर नतीजा आया। दोनों में से एक फ़ेल!'],
      en: ['I’m the eldest at home too. So I’m on the big brother’s side.', 'Poor man, buried in books day and night.', 'And the little one? Out playing football.', 'Somebody has to ask: where were you?', 'Then the results came. One of them failed!'],
      scenes: [
        { line: 0, actors: [{ id: 'elder', img: 'brother', x: 30, y: 18, h: 64, enter: 'left', voice: 1, acts: [wag(['बड़ा', 'eldest'], 1)] }] },
        { line: 1, actors: [{ ...study, acts: [{ act: 'lean', on: ['डूबा', 'buried'], by: 2 }] }, books(['किताबों', 'books'])] },
        { line: 2, actors: [{ ...run, acts: [hop(['फ़ुटबॉल', 'football'], 1.4)] }, ball(['फ़ुटबॉल', 'football'], [])] },
        { line: 3, actors: [{ ...scold, acts: [wag(['कहाँ', 'where'], 1.6)] }, down] },
        { line: 4, actors: [board] }] },
    zoya1: { lamp: 'monsoon', own: 'icon-cricket',
      hi: ['सच बताइए, टाइम-टेबल किसने नहीं बनाया?', 'सुबह छह बजे उठना, रात तक पढ़ना!', 'इस छोटे ने भी बनाया। एक दिन भी नहीं चला।', 'तितली दिखी, और वो गया!', 'पीछे से भैया: कहाँ थे?', 'अब नतीजा: एक पास, एक फ़ेल!'],
      en: ['Be honest, who hasn’t made a timetable?', 'Up at six, study till night!', 'This boy made one too. It didn’t last a day.', 'He saw a butterfly, and he was gone!', 'Behind him, big brother: where were you?', 'And the results: one passed, one failed!'],
      scenes: [
        { line: 0, actors: [{ id: 'boy', img: 'boy', x: 56, y: 18, h: 47, enter: 'right', voice: 1, acts: [hop(['छह', 'six'], 3)] }, plan(['टाइम', 'timetable'], ['चला', 'last'])] },
        { line: 3, actors: [{ ...run, acts: [hop(['गया', 'gone'], 1.4)] }, { id: 'fly', img: 'butterflies', x: 56, top: 13, h: 19, enter: 'press', on: ['तितली', 'butterfly'], by: .6, acts: [{ act: 'flutter', by: 1.6 }] }] },
        { line: 4, actors: [{ ...scold, acts: [wag(['कहाँ', 'where'], 1.6)] }, down] },
        { line: 5, actors: [board] }] },
    kabir1: { lamp: 'guava', own: 'icon-kite',
      hi: ['इस कहानी का छोटा भाई? वो मैं हूँ।', 'भैया कहें पढ़ो, और मैं मैदान में!', 'घर लौटो, तो सिर नीचे, बस सुनते रहो।', 'और नतीजा? दोनों में से एक फ़ेल!'],
      en: ['The little brother in this story? That’s me.', 'He says study, and I’m out in the field!', 'Come home, head down, and just listen.', 'And the results? One of them failed!'],
      scenes: [
        { line: 0, actors: [{ id: 'boy', img: 'boy', x: 34, y: 18, h: 54, enter: 'right', voice: 1, acts: [hop(['मैं', 'me'], 2)] }] },
        { line: 1, actors: [{ ...run, acts: [hop(['मैदान', 'field'], 1.4)] }, ball(['मैदान', 'field'], [])] },
        { line: 2, actors: [{ ...scold, acts: [wag(['सुनते', 'listen'], 2)] }, { ...down, acts: [{ act: 'droop', on: ['सिर', 'head'], by: 1.4 }] }] },
        { line: 3, actors: [board] }] }
  };
  /* The feed, most-liked first. These people and numbers are made up. */
  const who = { meera: { hi: 'मीरा', en: 'Meera' }, rohan: { hi: 'रोहन', en: 'Rohan' }, suresh: { hi: 'सुरेश', en: 'Suresh' }, zoya: { hi: 'ज़ोया', en: 'Zoya' }, kabir: { hi: 'कबीर', en: 'Kabir' } };
  const feed = [{ id: 'meera1', likes: 14 }, { id: 'rohan1', likes: 11 }, { id: 'suresh1', likes: 9 }, { id: 'zoya1', likes: 6 }, { id: 'kabir1', likes: 3 }], later = [{ id: 'meera2', likes: 8 }];
  const things = { 'icon-comic': { x: 52, h: 33, say: { hi: 'और मैं? बस कॉमिक्स!', en: 'And me? Comics, always!' } }, 'icon-cricket': { x: 62, h: 36, say: { hi: 'और मैं? बस क्रिकेट!', en: 'And me? Out playing cricket!' } }, 'icon-kite': { x: 51, h: 25, say: { hi: 'और मैं? छत पर, पतंग!', en: 'And me? On the roof, with a kite!' } } };
  const match = s => /comic|कॉमिक/i.test(s) ? 'icon-comic' : /cricket|क्रिकेट|\bbat\b|बैट|बल्ला/i.test(s) ? 'icon-cricket' : /kite|patang|पतंग/i.test(s) ? 'icon-kite' : null;
  /* The last scene is always about the teller, and the big brother has an opinion on it. own is a picture name; word is what they said when there is no picture. */
  const show = (id, lang, own = T[id].own, word) => {
    const t = T[id], o = things[own], lines = o || word ? [...t[lang], o ? o.say[lang] : `${lang === 'hi' ? 'और मैं?' : 'And me?'} ${word}!`] : t[lang];
    const last = { line: t[lang].length, actors: [{ ...scold, x: 5, voice: 0, acts: [wag(null, 1.5)] }, { id: 'own', ...(o ? { img: own, x: o.x, h: o.h } : { word, x: 47, h: 20 }), top: 18, enter: 'press', voice: 1, by: .8, acts: [wag(null, 2.3)] }] };
    return { ...Bolbo.fakeWords(lines), scenes: lines.length > t[lang].length ? [...t.scenes, last] : t.scenes, lamp: t.lamp };
  };
  const family = { hi: [{ name: 'पापा', img: 'icon-cricket', line: 'पापा: क्रिकेट, और क्या!' }, { name: 'माँ', img: 'icon-comic', line: 'माँ: कॉमिक्स, छिपकर!' }, { name: 'आप', img: 'icon-kite', line: 'आप: पतंग!' }], en: [{ name: 'Papa', img: 'icon-cricket', line: 'Papa: cricket, what else!' }, { name: 'Maa', img: 'icon-comic', line: 'Maa: comics, in secret!' }, { name: 'You', img: 'icon-kite', line: 'You: kites!' }] };
  /* The page builder. {word|meaning} marks a word that opens a slip. Part 2 and 3 open on their hook. */
  const page = (lang, part = 1) => {
    const d = text[lang], word = s => Bolbo.esc(s).replace(/\{([^|}]+)\|([^}]+)\}/g, (_, w, m) => `<button type="button" class="b-word" data-m="${m}">${w}</button>`);
    const e = Bolbo.el(`<article class="b-page" lang="${lang}"></article>`), art = { 1: { 1: 'brother-study', 6: 'boy-run' }, 2: { 8: 'icon-kite' }, 3: {} }[part];
    const all = part === 1 ? d.p : d['p' + part].slice(0, -1), last = part === 1 ? d.last : d['p' + part].at(-1);
    e.innerHTML = (part === 1 ? `<h1>${d.title}</h1><p class="by">${d.by}</p>` : `<p class="by top">${d.title}, ${d['by' + part]}</p>`)
      + all.map((p, i) => `<p${part > 1 && !i ? ' class="first"' : ''}>${art[i] ? `<img class="art" data-n="${art[i]}" alt="" src="${Bolbo.pic(art[i])}">` : ''}${word(p)}</p>`).join('') + `<p class="last">${last}</p>`;
    e.addEventListener('click', v => { const w = v.target.closest('.b-word'), open = e.querySelector('.b-slip'); if (open) open.remove(); if (w && !(open && open.parentNode === w)) { const s = document.createElement('span'); s.className = 'b-slip'; s.setAttribute('role', 'status'); s.textContent = w.dataset.m; w.append(s); const over = s.getBoundingClientRect().right - e.getBoundingClientRect().right + 16; if (over > 0) s.style.left = -over + 'px'; } });
    return e;
  };
  return { text, ui, show, match, family, page, who, feed, later };
})();
