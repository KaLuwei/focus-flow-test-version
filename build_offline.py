"""Rebuild the portable workshop. No account or private database is included."""
import base64, json
from pathlib import Path
ROOT=Path(__file__).resolve().parent
def render(online=False):
    read=lambda f:(ROOT/f).read_text(encoding='utf-8')
    def media(filename):
        if online:
            return 'seed/' + filename
        mime = 'video/mp4' if filename.endswith('.mp4') else 'image/jpeg'
        data = base64.b64encode((ROOT/'seed'/filename).read_bytes()).decode()
        return f'data:{mime};base64,{data}'
    lessons=json.loads(read('seed/lessons.json'))
    for item in lessons:
        item.update(short=media(item['id']+'-recap.mp4'),shortCover=media(item['id']+'-recap.jpg'),movie=media(item['id']+'.mp4'),poster=media(item['id']+'.jpg'))
    obj=dict(lessons=lessons,names={k:t for k,t,_ in json.loads(read('seed/courses.json'))})
    obj.update(desc={k:d for k,t,d in json.loads(read('seed/courses.json'))},intro=media('login-intro.mp4'),introCover=media('login-intro.jpg'),studentGuide=media('student-tour.mp4'),studentCover=media('student-tour.jpg'),guide=media('guide.mp4'),cover=media('studio.jpg'),quizzes=json.loads(read('seed/challenges.json')))
    if online:
        # Pages keeps the v23 classroom scripts separate from the embedded offline edition.
        result = read('pages/template.html')
        sources = {
            'STYLE': 'static/labs.css', 'DESIGN': 'static/design.css',
            'PLAYCSS': 'static/playlab.css', 'STAFFCSS': 'static/staff19.css',
            'DESKCSS': 'portable/desk.css', 'SHELLCSS': 'static/v18.css',
            'ENGINE': 'static/practice.js', 'TOUR': 'static/tour.js',
            'LESSONLAB': 'static/lessonlab.js', 'PLAYLAB': 'static/playlab.js',
            'SHELL18': 'static/v18.js',
        }
        for tag, path in sources.items():
            marker = '/*' + tag + '*/'
            if result.count(marker) != 1:
                raise ValueError('Missing or duplicate Pages template marker ' + tag)
            result = result.replace(marker, read(path))
        return result.replace('/*DATA*/null', json.dumps(obj, ensure_ascii=False).replace('<', r'\u003c'))
    result=read('portable/template.html').replace('/*STYLE*/',read('static/labs.css')).replace('/*ENGINE*/',read('static/practice.js')).replace('/*APP*/',read('portable/app.js'))
    result=result.replace('/*DESIGN*/',read('static/design.css')+read('static/playlab.css')).replace('/*TOUR*/',read('static/tour.js')+'\n'+read('static/lessonlab.js')+'\n'+read('static/playlab.js')).replace('/*ENTRY*/',read('portable/entry.js'))
    result=result.replace('/*SHELL18*/',read('static/v18.js')).replace('/*DESK18*/',read('portable/staff19.js')+'\n'+read('portable/desk.js')).replace('</style>',read('static/v18.css')+read('portable/desk.css')+read('static/staff19.css')+'</style>',1)
    result=result.replace('/*DATA*/null',json.dumps(obj,ensure_ascii=False).replace('<',r'\u003c'))
    return result

if __name__ == '__main__':
    import argparse
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--pages', action='store_true', help='Generate the GitHub Pages entry point with relative media URLs')
    args = parser.parse_args()
    output = 'index.html' if args.pages else 'focus-flow-test-version.html'
    (ROOT/output).write_text(render(online=args.pages), encoding='utf-8')
