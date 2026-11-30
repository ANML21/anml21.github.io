/* Add verified, publicly available journal articles and bilingual news here.
 * Dates use ISO YYYY-MM-DD or YYYY-MM. Prefer issue publication date when available,
 * otherwise the online publication date. Only published articles appear on the homepage.
 * For equal news dates, preserve source board order. This is a local content file,
 * not an automated synchronization with the legacy website.
 */
(()=>{'use strict';
const records={
  "publications": [
    {
      "title": "Bond-Competition-Driven Enhancement of Surface Basicity and Interfacial Interaction to Boost Photocatalytic Syngas Production",
      "journal": "Advanced Science",
      "date": "2026-10-23",
      "dateLabel": "2026.10.23",
      "citation": "13(59), e76890",
      "status": "published",
      "url": "https://doi.org/10.1002/advs.76890"
    },
    {
      "title": "Hybridization of cobalt oxide with holey 2D niobium nitride nanosheets to promote oxygen evolution reaction",
      "journal": "Bulletin of the Korean Chemical Society",
      "date": "2026-10",
      "dateLabel": "2026.10",
      "citation": "47(10), 1213–1220",
      "status": "published",
      "url": "https://doi.org/10.1002/bkcs.70220"
    },
    {
      "title": "Defect-assisted modulation of electrocatalytic operation mechanism and interfacial coupling in TiN-LDH nanohybrid",
      "journal": "Chemical Engineering Journal",
      "date": "2026-09-15",
      "dateLabel": "2026.09.15",
      "citation": "544, 179077",
      "status": "published",
      "url": "https://www.sciencedirect.com/science/article/pii/S1385894726065381"
    },
    {
      "title": "Precise engineering of bimetallic sites via molecular coordination strategy for enhanced bifunctional oxygen electrocatalysis",
      "journal": "Science Bulletin",
      "date": "2026-08-24",
      "dateLabel": "2026.08.24",
      "citation": "Online publication",
      "status": "published",
      "url": "https://doi.org/10.1016/j.scib.2026.08.053"
    }
  ],
  "news": [
    {
      "date": "2026-08",
      "title": "We welcome a new intern, Si-eun Jeong, to ANML21.",
      "ko": "정시은 학생이 연구실 인턴으로 합류했습니다."
    },
    {
      "date": "2026-07",
      "title": "Dong Wook Lee received the Best Oral Presentation Award at the KCS Materials Chemistry Division Summer Symposium.",
      "ko": "이동욱 학생, 대한화학회 재료화학분과 하계심포지움 최우수구두발표상 수상."
    },
    {
      "date": "2026-07",
      "title": "We welcome a new intern, Dong-ha Kim, to ANML21.",
      "ko": "김동하 학생이 연구실 인턴으로 합류했습니다."
    },
    {
      "date": "2026-06",
      "title": "Professor Seong-Ju Hwang was selected for the Ministry of Science and ICT Leading Researcher Program.",
      "ko": "황성주 교수님, 과학기술정보통신부 기초연구사업 리더연구자 선정."
    }
  ]
};
function ordered(items){return items.slice().sort((a,b)=>b.date.localeCompare(a.date))}
function node(tag,text,ko){const e=document.createElement(tag);e.textContent=text;if(ko)e.dataset.ko=ko;return e}
function render(target,type,limit){if(!target)return;let list=ordered(records[type].filter(r=>type!=='publications'||r.status==='published'));if(limit)list=list.slice(0,limit);const fragment=document.createDocumentFragment();for(const r of list){const item=document.createElement('article');item.className='item';const h=node('h3','');if(type==='publications'){const a=node('a',r.title);a.href=r.url;h.append(a);item.append(h,node('small',[r.journal,r.citation,r.dateLabel].filter(Boolean).join(' · ')));}else{item.append(node('small',r.date.replace(/-/g,'.')));h.textContent=r.title;h.dataset.ko=r.ko;item.append(h);}fragment.append(item)}target.replaceChildren(fragment)}
window.ANMLContent={render};
})();