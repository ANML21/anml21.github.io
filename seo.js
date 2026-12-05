/* Shared search metadata. Canonical URLs point to static GitHub Pages entries; legacy query links remain supported. */
(()=>{'use strict';
const home={
  "en": [
    "ANML21 | Seong-Ju Hwang Lab, Yonsei University",
    "Advanced Nano-energy Materials Laboratory at Yonsei University, led by Prof. Seong-Ju Hwang. Functional nanomaterials, rechargeable batteries, photocatalysis and electrocatalysis."
  ],
  "ko": [
    "연세대학교 나노에너지신소재연구실 | 황성주 교수 · ANML21",
    "연세대학교 황성주 교수의 나노에너지신소재연구실. 기능성 나노소재, 이차전지, 광촉매, 전기화학 촉매 및 첨단 소재 분석 연구를 소개합니다."
  ]
};
const pages={
  "introduction": [
    [
      "Laboratory Introduction",
      "연구실 소개"
    ],
    [
      "Discover our research mission, nanomaterials design and energy materials research at Yonsei University.",
      "연세대학교 나노에너지신소재연구실의 연구 목표, 나노소재 설계 및 에너지 소재 연구를 소개합니다."
    ]
  ],
  "research": [
    [
      "Research Fields",
      "연구 분야"
    ],
    [
      "Functional nanomaterials, energy storage, photocatalysis, electrocatalysis and advanced characterization.",
      "기능성 나노소재, 에너지 저장 소재, 광촉매, 전기화학 촉매 및 첨단 소재 분석 연구를 소개합니다."
    ]
  ],
  "professor": [
    [
      "Prof. Seong-Ju Hwang",
      "황성주 교수"
    ],
    [
      "Academic profile, career, honors, research interests and publications of Professor Seong-Ju Hwang at Yonsei University.",
      "연세대학교 황성주 교수의 학력, 경력, 수상, 연구 관심 분야 및 논문 정보를 소개합니다."
    ]
  ],
  "research-professor": [
    [
      "Research Professors",
      "연구교수"
    ],
    [
      "Meet the research professors of ANML21 at Yonsei University.",
      "연세대학교 나노에너지신소재연구실의 연구교수를 소개합니다."
    ]
  ],
  "postdoc": [
    [
      "Postdoctoral Researchers",
      "박사후연구원"
    ],
    [
      "Meet the postdoctoral researchers of ANML21 at Yonsei University.",
      "연세대학교 나노에너지신소재연구실의 박사후연구원을 소개합니다."
    ]
  ],
  "student": [
    [
      "Graduate Students",
      "학생"
    ],
    [
      "Meet the graduate students of ANML21 at Yonsei University.",
      "연세대학교 나노에너지신소재연구실의 대학원생을 소개합니다."
    ]
  ],
  "researcher": [
    [
      "Researchers",
      "연구원"
    ],
    [
      "Meet the researchers of ANML21 at Yonsei University.",
      "연세대학교 나노에너지신소재연구실의 연구원을 소개합니다."
    ]
  ],
  "alumni": [
    [
      "Alumni",
      "졸업생"
    ],
    [
      "Explore ANML21 alumni and their academic and professional careers.",
      "연세대학교 나노에너지신소재연구실 졸업생과 진로를 소개합니다."
    ]
  ],
  "facilities": [
    [
      "Research Facilities",
      "연구 시설"
    ],
    [
      "Explore our research instruments and materials synthesis and characterization facilities.",
      "나노소재 합성, 전기화학 평가 및 첨단 소재 분석 연구 장비를 소개합니다."
    ]
  ],
  "leader-paper": [["Leader Project Publications","리더과제성과 논문"],["Publications registered as outcomes of the Leader Research Program at ANML21.","ANML21 리더연구과제의 등록 논문 성과를 확인할 수 있습니다."]],
  "leader-patent": [["Leader Project Patents","리더과제성과 특허"],["Patents registered as outcomes of the Leader Research Program at ANML21.","ANML21 리더연구과제의 등록 특허 성과를 확인할 수 있습니다."]],
  "paper": [
    [
      "Research Publications",
      "연구 논문"
    ],
    [
      "Browse scientific publications by the Advanced Nano-energy Materials Laboratory at Yonsei University.",
      "연세대학교 황성주 교수 연구실의 나노소재, 에너지 저장 및 촉매 분야 연구 논문을 확인할 수 있습니다."
    ]
  ],
  "patent": [
    [
      "Patents",
      "특허"
    ],
    [
      "Browse patents filed and registered by ANML21 researchers.",
      "나노에너지신소재연구실의 특허 출원 및 등록 실적을 확인할 수 있습니다."
    ]
  ],
  "international-conference": [
    [
      "International Conferences",
      "국제학회"
    ],
    [
      "Explore international conference presentations and invited talks from ANML21.",
      "나노에너지신소재연구실의 국제학회 발표 및 초청 강연 실적입니다."
    ]
  ],
  "local-conference": [
    [
      "Domestic Conferences",
      "국내학회"
    ],
    [
      "Explore domestic conference presentations and invited talks from ANML21.",
      "나노에너지신소재연구실의 국내학회 발표 및 초청 강연 실적입니다."
    ]
  ],
  "book": [
    [
      "Books and Book Chapters",
      "저서"
    ],
    [
      "Browse books and book chapters by ANML21 researchers.",
      "나노에너지신소재연구실의 저서 및 책 수록 연구 실적을 확인할 수 있습니다."
    ]
  ],
  "lecture": [
    [
      "Lectures",
      "강의"
    ],
    [
      "Courses and lecture information from Professor Seong-Ju Hwang at Yonsei University.",
      "연세대학교 황성주 교수의 강의 및 교과목 정보입니다."
    ]
  ],
  "news": [
    [
      "Laboratory News",
      "공지·소식"
    ],
    [
      "Latest research news, achievements and announcements from ANML21.",
      "나노에너지신소재연구실의 최신 연구 성과, 공지 및 소식을 확인할 수 있습니다."
    ]
  ],
  "gallery": [
    [
      "Laboratory Gallery",
      "갤러리"
    ],
    [
      "Photos of ANML21 laboratory activities and events.",
      "나노에너지신소재연구실의 행사와 연구실 활동 사진입니다."
    ]
  ],
  "seminar": [
    [
      "Seminar Schedule",
      "세미나 일정"
    ],
    [
      "Research presentations and journal review seminar schedules at ANML21.",
      "나노에너지신소재연구실의 연구 발표 및 논문 리뷰 세미나 일정입니다."
    ]
  ]
};
const root='https://anml21.github.io/';
const labName='Advanced Nano-energy Materials Laboratory',alt=['ANML21','나노에너지신소재연구실'];
const topicMeta={"materials":{"tab":"general","en":"Functional Nanomaterials","ko":"기능성 나노소재","enDesc":"Low-dimensional inorganic nanostructures and nanosheet-based functional hybrids.","koDesc":"저차원 무기 나노소재와 나노시트 기반 기능성 나노혼성체."},"storage":{"tab":"general","en":"Energy Storage","ko":"에너지 저장 소재","enDesc":"Electrode and interface design for rechargeable batteries and supercapacitors.","koDesc":"이차전지와 슈퍼커패시터용 전극 및 계면 설계."},"photo":{"tab":"general","en":"Photocatalysis","ko":"광촉매 소재","enDesc":"Photocatalytic nanohybrids for solar-driven chemical transformations.","koDesc":"태양광 기반 화학반응을 위한 광촉매 나노혼성체."},"electro":{"tab":"general","en":"Electrocatalysis","ko":"전기화학 촉매 소재","enDesc":"Hybrid electrocatalysts with controlled active sites and interfacial electronic structures.","koDesc":"활성점과 계면 전자구조가 제어된 혼성형 전기화학 촉매."},"analysis":{"tab":"general","en":"Advanced Characterization","ko":"첨단 소재 분석","enDesc":"Local structure and electronic structure analysis to elucidate reaction mechanisms.","koDesc":"반응 메커니즘 규명을 위한 국소구조 및 전자구조 분석."},"lattice-defects":{"tab":"leader","en":"Lattice Defect & Interface Engineering","ko":"격자결함 및 혼성계면 제어","enDesc":"Precision control of lattice defects and hybrid interfaces to regulate catalytic activity and stability.","koDesc":"격자결함과 혼성계면의 정밀 제어를 통한 촉매 활성 및 안정성 조절."},"external-stimuli":{"tab":"leader","en":"Defects & External Stimuli","ko":"결함과 외부자극","enDesc":"Interactions between lattice defects and external physical stimuli.","koDesc":"격자결함과 물리적 외부자극 간 상호작용."},"chirality-spin":{"tab":"leader","en":"Chirality, Radicals & Reaction Selectivity","ko":"카이랄성·라디칼과 반응 선택성","enDesc":"Spin-dependent charge transfer and radical chemistry at lattice defects for control of catalytic reaction pathways.","koDesc":"격자결함에서의 스핀 의존적 전하전달 및 라디칼 화학을 통한 반응 경로 제어."}};
const leaderMeta={"en":"Leader Research Program","ko":"리더연구과제","enDesc":"Defectronics research on lattice defects, hybrid interfaces, external stimuli, chirality and reaction selectivity.","koDesc":"격자결함, 혼성계면, 외부자극, 카이랄성과 반응 선택성을 다루는 디펙트로닉스 연구."};
const isSection=location.pathname.endsWith('/section.html')||!!document.documentElement.dataset.anmlRoute;
const route=new URL(location.href),routeParams=()=>(window.ANMLRouteParams?window.ANMLRouteParams():new URLSearchParams(location.search));
const requested=routeParams().get('view')||'introduction';
const key=Object.hasOwn(pages,requested)?requested:'introduction';
if(isSection){
 if(document.documentElement.dataset.anmlRoute)route.search=routeParams().toString();
 let changed=false;
 if(requested!==key){route.searchParams.set('view',key);route.searchParams.delete('tab');route.searchParams.delete('topic');route.hash='';window.ANMLRouteNotice='view';changed=true}
 if(key==='research'&&route.searchParams.has('tab')&&!['general','leader'].includes(route.searchParams.get('tab'))){route.searchParams.set('tab','general');changed=true;window.ANMLRouteNotice='tab'}
 if(changed)history.replaceState(history.state,'',route.href);
}
function canonical(){
 if(!isSection)return root;
 const p=routeParams();
 if(key!=='research')return new URL('section-'+key+'.html',root).href;
 const tab=p.get('tab')==='leader'?'leader':'general',topic=p.get('topic')||'';
 if(topic&&Object.hasOwn(topicMeta,topic)&&topicMeta[topic].tab===tab)return new URL('section-research-'+topic+'.html',root).href;
 if(topic&&/^[a-z0-9-]{1,100}$/i.test(topic)){const u=new URL('section.html?view=research',root);u.searchParams.set('tab',tab);u.searchParams.set('topic',topic);return u.href}
 return new URL(tab==='leader'?'section-research-leader.html':'section-research.html',root).href;
}
function routeMetadata(){
 const entry=pages[key],p=routeParams();
 if(key==='research'){
  const topic=p.get('topic'),tab=p.get('tab')==='leader'?'leader':'general';
  if(topic&&Object.hasOwn(topicMeta,topic)&&topicMeta[topic].tab===tab){const t=topicMeta[topic];return [[t.en,t.ko],[t.enDesc,t.koDesc]]}
  if(!topic&&tab==='leader')return [[leaderMeta.en,leaderMeta.ko],[leaderMeta.enDesc,leaderMeta.koDesc]];
 }
 return entry;
}
function updateCanonical(){let link=document.querySelector('link[rel="canonical"]');if(!link){link=document.createElement('link');link.rel='canonical';document.head.append(link)}link.href=canonical();return link.href}
function meta(name,value,property=false){const attr=property?'property':'name';let tag=document.querySelector('meta['+attr+'="'+name+'"]');if(!tag){tag=document.createElement('meta');tag.setAttribute(attr,name);document.head.append(tag)}tag.content=value}
function apply(lang='en'){
 const current=updateCanonical(),ko=lang==='ko',i=ko?1:0;
 let [title,description]=home[ko?'ko':'en'];
 if(isSection){
  const entry=routeMetadata(),heading=document.getElementById('detail-title');
  const researchOverview=key==='research'&&!routeParams().get('topic');
  // Fixed route SEO titles are intentionally independent of editable menu and
  // visible heading labels. A custom research topic still uses its actual heading.
  const custom=key==='research'&&!researchOverview&&!document.documentElement.hasAttribute('data-research-topic-pending')?heading?.dataset[ko?'ko':'en']:null;
  const label=custom||entry[0][i];
  title=(window.ANMLPlainInline?.(label)||label)+(ko?' | ANML21 · 연세대학교':' | ANML21 · Yonsei University');
  description=entry[1][i];
 }
 document.title=title;meta('description',description);meta('og:title',title,true);meta('og:description',description,true);meta('og:site_name','ANML21',true);meta('og:type','website',true);meta('og:url',current,true);meta('twitter:card','summary_large_image');
}
function structured(){const current=canonical(),graph=[];const lab={'@type':'Organization','@id':root+'#lab',name:labName,alternateName:alt,url:root,parentOrganization:{'@type':'CollegeOrUniversity',name:'Yonsei University',alternateName:'연세대학교',url:'https://www.yonsei.ac.kr/'},address:{'@type':'PostalAddress',streetAddress:'50 Yonsei-ro, Seodaemun-gu',addressLocality:'Seoul',postalCode:'03722',addressCountry:'KR'}};
const person={'@type':'Person','@id':root+'#seong-ju-hwang',name:'Seong-Ju Hwang',alternateName:'황성주',jobTitle:'Professor',url:new URL('section-professor.html',root).href,affiliation:{'@id':root+'#lab'},sameAs:['https://scholar.google.com/citations?user=W7ATlgIAAAAJ']};
if(!isSection){graph.push(lab,{'@type':'WebSite','@id':root+'#website',name:'ANML21',alternateName:[labName,'나노에너지신소재연구실'],url:root,publisher:{'@id':root+'#lab'},inLanguage:['en','ko']});}
else if(key==='professor'){graph.push(lab,person,{'@type':'ProfilePage',url:current,mainEntity:{'@id':person['@id']},inLanguage:['en','ko']});}
else{graph.push({'@type':'WebPage',url:current,name:routeMetadata()[0][0],description:routeMetadata()[1][0],isPartOf:{'@id':root+'#website'},inLanguage:['en','ko']});}
const node=document.getElementById('anml-search-schema')||document.createElement('script');node.type='application/ld+json';node.id='anml-search-schema';node.textContent=JSON.stringify({'@context':'https://schema.org','@graph':graph});document.head.append(node);}
window.ANMLSEO={apply};apply(document.documentElement.lang||'en');structured();
const refresh=()=>{apply(document.documentElement.lang||'en');structured()};window.addEventListener('popstate',refresh);window.addEventListener('research-tab-change',refresh);document.addEventListener('anml-detail-rendered',refresh);
})();