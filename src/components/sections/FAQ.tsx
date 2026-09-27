'use client'

import { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import AnimatedSection from '@/components/ui/AnimatedSection'
import { SectionHeading } from '@/components/ui/SectionHeading'
import StructuredData from '@/components/seo/StructuredData'
import { getFAQPageStructuredData } from '@/lib/utils/seo'
import { ChevronDown } from 'lucide-react'

const faqItems = [
  {
    question: 'Как проходит работа?',
    answer: 'Вы описываете запрос → я проверяю отсутствие красных флагов → отправляю опросник → формирую картину здоровья → проводим консультацию → при сопровождении я остаюсь с вами в процессе.',
  },
  {
    question: 'Работаешь ли ты онлайн?',
    answer: 'Да, я работаю онлайн по всей России.',
  },
  {
    question: 'Есть ли состояния, с которыми ты не работаешь?',
    answer: 'Да. Я не работаю при: онкологических заболеваниях, тяжёлых психиатрических диагнозах, острых состояниях, требующих немедленного врачебного вмешательства. Если есть сомнения — лучше написать и уточнить.',
  },
  {
    question: 'Нужно ли сразу сдавать анализы?',
    answer: 'Нет. Я рекомендую анализы только по показаниям, когда понимаю, что они действительно нужны.',
  },
  {
    question: 'Ты назначаешь лекарства?',
    answer: 'Нет. Я работаю в рамках нутрициологии и образа жизни и при необходимости рекомендую обратиться к врачу.',
  },
  {
    question: 'Подойдёт ли мне твой формат?',
    answer: 'Если вы хотите: без диет, без давления, с пониманием процессов и с поддержкой — скорее всего, да. Если сомневаетесь, мы обсудим это перед началом работы.',
  },
]

export default function FAQ() {
  const [openIndex, setOpenIndex] = useState<number | null>(null)

  const toggleItem = (index: number) => {
    setOpenIndex(openIndex === index ? null : index)
  }

  const faqStructuredData = getFAQPageStructuredData(faqItems)

  return (
    <>
      <StructuredData data={faqStructuredData} />
      <AnimatedSection
        id="faq"
        className="py-12 xs:py-16 sm:py-20 md:py-24 bg-beige-50"
      >
        <div className="container mx-auto overflow-x-hidden">
          <div className="max-w-4xl mx-auto">
            <SectionHeading
              title="Часто задаваемые вопросы"
              subtitle="Ответы на самые популярные вопросы"
            />

            <div className="space-y-3 xs:space-y-4">
              {faqItems.map((item, index) => {
                const isOpen = openIndex === index
                const number = String(index + 1).padStart(2, '0')
                return (
                  <motion.div
                    key={index}
                    className={`bg-white rounded-xl xs:rounded-2xl overflow-hidden transition-all duration-300 ${
                      isOpen
                        ? 'border border-accent-300 border-l-4 border-l-accent-400 shadow-md'
                        : 'border border-beige-200 hover:border-sage-300 hover:shadow-sm'
                    }`}
                    initial={{ opacity: 0, y: 20 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true }}
                    transition={{ duration: 0.4, delay: index * 0.1 }}
                  >
                    <button
                      onClick={() => toggleItem(index)}
                      aria-expanded={isOpen}
                      aria-controls={`faq-answer-${index}`}
                      className="w-full px-4 xs:px-6 py-4 xs:py-5 flex items-center justify-between text-left hover:bg-sage-50/50 transition-colors min-h-touch"
                    >
                      <div className="flex items-center gap-3 xs:gap-4 pr-3 xs:pr-4">
                        <span className="text-sage-200 font-serif font-bold text-lg xs:text-xl flex-shrink-0">
                          {number}
                        </span>
                        <span className="text-sm xs:text-base sm:text-lg font-semibold text-sage-900">
                          {item.question}
                        </span>
                      </div>
                      <motion.div
                        animate={{ rotate: isOpen ? 180 : 0 }}
                        transition={{ duration: 0.3 }}
                        className={`flex-shrink-0 transition-colors duration-300 ${
                          isOpen ? 'text-accent-700' : 'text-sage-600'
                        }`}
                      >
                        <ChevronDown className="w-5 h-5 xs:w-6 xs:h-6" />
                      </motion.div>
                    </button>
                    <AnimatePresence>
                      {isOpen && (
                        <motion.div
                          id={`faq-answer-${index}`}
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: 'auto', opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          transition={{ duration: 0.3 }}
                          className="overflow-hidden"
                        >
                          <div className="px-4 xs:px-6 pb-4 xs:pb-5 ml-0 xs:ml-10">
                            <div className="bg-sage-50/30 rounded-lg p-3 xs:p-4 text-sm xs:text-base text-sage-600 leading-relaxed">
                              {item.answer}
                            </div>
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </motion.div>
                )
              })}
            </div>
          </div>
        </div>
      </AnimatedSection>
    </>
  )
}
