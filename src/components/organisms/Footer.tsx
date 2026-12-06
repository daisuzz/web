import * as React from 'react';
// @ts-ignore
import * as style from "./Footer.module.css"

const Footer: React.FC = () => {
    return (
        <footer className={style.footer}>
            <div className={style.inner}>
                <span>© {new Date().getFullYear()} Daisaku Suzuki</span>
                <a href="#top">ページの先頭へ</a>
            </div>
        </footer>
    )
}

export default Footer;
