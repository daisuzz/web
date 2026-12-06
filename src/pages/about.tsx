import * as React from "react"
import {PageProps} from "gatsby"
import Layout from "../components/Layout"
// @ts-ignore
import * as style from "./about.module.css"

const PERSON_STRUCTURED_DATA = {
    "@context": "https://schema.org",
    "@type": "Person",
    name: "Daisaku Suzuki",
    url: "https://daisuzz.dev",
    image: "https://daisuzz.dev/avatar/profile.jpg",
    jobTitle: "Dev team lead",
    sameAs: [
        "https://github.com/daisuzz",
        "https://www.linkedin.com/in/daisuzz/",
        "https://x.com/daisuzz",
        "https://www.instagram.com/_daisuzz_frtg/",
    ],
}

const AboutPage: React.FC<PageProps> = ({location}) => {
    return (
        <Layout
            pageTitle="Daisaku Suzuki"
            description="Daisaku Suzukiの個人サイト。Kotlin/Java/TypeScriptを中心とした技術ブログ記事とプロフィールを掲載。"
            path={location.pathname}
            structuredData={PERSON_STRUCTURED_DATA}
        >
            <section className={style.hero}>
                <h1 className={style.heroTitle}>Daisaku Suzuki</h1>
                <div className={style.heroLinks}>
                    <a href="https://github.com/daisuzz">GitHub</a>
                    <a href="https://www.linkedin.com/in/daisuzz/">LinkedIn</a>
                    <a href="https://x.com/daisuzz">X</a>
                    <a href="https://www.instagram.com/_daisuzz_frtg/">Instagram</a>
                </div>
            </section>

            <section id="about" className={style.about}>
                <h2 className={style.aboutLabel}>About</h2>
                <div className={style.aboutGrid}>
                    <div>
                        <span className={style.aboutFieldLabel}>Stack</span>
                        <br/>
                        Kotlin, Java, Spring Boot
                    </div>
                    <div>
                        <span className={style.aboutFieldLabel}>Role</span>
                        <br/>
                        Dev team lead (30+), Scrum Master
                    </div>
                    <div>
                        <span className={style.aboutFieldLabel}>Interests</span>
                        <br/>
                        DDD, DevEx, Software Design
                    </div>
                </div>
            </section>
        </Layout>
    )
}

export default AboutPage
