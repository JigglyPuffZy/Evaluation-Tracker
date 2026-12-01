export const RATING_SCALE_MAX = 4

export const RATING_FIELD_KEYS = [
  'relevance_content_job',
  'relevance_topics_needs',
  'materials_organization',
  'examples_practical',
  'knowledge_expertise',
  'responded_queries',
  'evidence_based',
  'theory_practical',
  'presentation_clear',
  'visual_aids',
  'pacing_timing',
  'encouraged_participation',
  'confidence_feedback',
  'courtesy_professionalism',
  'rapport_participants',
  'gained_knowledge',
  'apply_learning',
  'competence_improved',
  'inspired_learning',
  'venue_conducive',
  'av_equipment',
  'schedule_pacing',
  'meals_refreshments',
  'support_staff',
  'overall_satisfaction',
  'recommend_likelihood',
] as const

export type RatingFieldKey = (typeof RATING_FIELD_KEYS)[number]

export const RATING_FIELD_LABELS: Record<RatingFieldKey, string> = {
  relevance_content_job: 'Relevance of training content to job or function',
  relevance_topics_needs: 'Appropriateness of learning objectives to participants’ needs',
  materials_organization: 'Adequacy and organization of training materials provided',
  examples_practical: 'Integration of examples, case studies, or practical applications',
  knowledge_expertise: 'Demonstrated in-depth knowledge and expertise on the topic',
  responded_queries: 'Responded effectively to participants’ queries',
  evidence_based: 'Integrated updated, evidence-based or recent developments',
  theory_practical: 'Balanced theory with practical applications',
  presentation_clear: 'Presentation was clear, organized, and engaging',
  visual_aids: 'Used effective visual aids or instructional materials',
  pacing_timing: 'Maintained appropriate pacing and timing',
  encouraged_participation: 'Encouraged participation and discussion',
  confidence_feedback: 'Demonstrated approachability and openness to feedback',
  courtesy_professionalism: 'Exhibited courtesy and professionalism throughout the session',
  rapport_participants: 'Established good rapport with participants',
  gained_knowledge: 'I have gained new and relevant knowledge',
  apply_learning: 'I can apply what I learned to my work or projects',
  competence_improved: 'The training improved my competence or performance potential',
  inspired_learning: 'The training inspired me to pursue further learning',
  venue_conducive: 'The venue was conducive to learning (lighting, sound, ventilation, seating)',
  av_equipment: 'Audio-visual facilities and equipment functioned properly',
  schedule_pacing: 'Training schedule and pacing were suitable',
  meals_refreshments: 'Meals and snacks were satisfactory in quality and quantity',
  support_staff: 'Support staff and technical personnel were helpful and responsive',
  overall_satisfaction: 'Overall satisfaction with the training activity',
  recommend_likelihood: 'Likelihood of recommending similar training to others',
}

export const EVALUATION_SECTIONS = [
  {
    id: 'part1',
    title: 'Part I — Training Content and Delivery',
    fields: [
      'relevance_content_job',
      'relevance_topics_needs',
      'materials_organization',
      'examples_practical',
    ] as const,
  },
  {
    id: 'part2',
    title: 'Part II — Resource Speakers',
    fields: [
      'knowledge_expertise',
      'responded_queries',
      'evidence_based',
      'theory_practical',
      'presentation_clear',
      'visual_aids',
      'pacing_timing',
      'encouraged_participation',
      'confidence_feedback',
      'courtesy_professionalism',
      'rapport_participants',
    ] as const,
  },
  {
    id: 'part3',
    title: 'Part III — Learning Outcomes and Application',
    fields: [
      'gained_knowledge',
      'apply_learning',
      'competence_improved',
      'inspired_learning',
    ] as const,
  },
  {
    id: 'part4',
    title: 'Part IV — Training Environment and Logistics',
    fields: [
      'venue_conducive',
      'av_equipment',
      'schedule_pacing',
      'meals_refreshments',
      'support_staff',
    ] as const,
  },
  {
    id: 'part5',
    title: 'Part V — Overall Assessment',
    fields: ['overall_satisfaction', 'recommend_likelihood'] as const,
  },
] as const

export const PART_VI_SECTION = {
  id: 'part6',
  title: 'Part VI — Comments',
  fields: [
    {
      key: 'areas_for_improvement',
      label: 'Areas for improvement',
    },
    {
      key: 'future_suggestions',
      label: 'Future training suggestions',
    },
  ] as const,
} as const

export type SectionId = (typeof EVALUATION_SECTIONS)[number]['id']

export const EVALUATION_CSV_HEADERS = [
  'evaluator_name',
  'training_title',
  'contact_number',
  'venue',
  'training_date',
  ...RATING_FIELD_KEYS,
  'areas_for_improvement',
  'future_suggestions',
] as const

export type EvaluationRow = {
  id: string
  evaluator_name: string
  training_title: string
  contact_number: string
  /** Resource speaker (QMS TOS-TRN-08-04). */
  speaker?: string
  /** Random id shared by this person's evaluation and CSF (online combined link only). */
  respondent_token?: string
  /** When the online form was submitted (absent for imported rows). */
  submitted_at?: string
  venue: string
  training_date: string
  areas_for_improvement: string
  future_suggestions: string
} & Record<RatingFieldKey, number>

export const RATING_BANDS = [
  { score: 4, label: 'Strongly Agree / Excellent' },
  { score: 3, label: 'Agree / Very Satisfactory' },
  { score: 2, label: 'Disagree / Needs Improvement' },
  { score: 1, label: 'Strongly Disagree / Poor' },
] as const

/** Printed Training Evaluation Form (TOS TRN 08 04) layout, in paper order. */
export const EVAL_FORM_DOC = {
  title: 'Training Evaluation Form',
  instructions:
    'Please take a few minutes to carefully accomplish this form. Read each statement carefully under every section. Encircle the number that best represents your rating based on the 4-point scale below:',
  openEndedNote:
    'In the Open-Ended Feedback Section, write your specific comments, suggestions, or recommendations for improvement.',
  footer:
    'NOTE: All responses will be treated with confidentiality and used solely for training improvement and reporting purposes in accordance with the Data Privacy Act of 2012 (RA 10173) and ISO 9001:2015 QMS feedback mechanisms.',
  improveQuestion: '1. What areas could be improved for future trainings?',
  suggestQuestion: '2. Suggestions for future training topics or areas of interest:',
} as const

export const EVAL_FORM_PARTS: readonly {
  id: string
  title: string
  groups: readonly { heading?: string; fields: readonly RatingFieldKey[] }[]
}[] = [
  {
    id: 'part1',
    title: 'PART I. TRAINING CONTENT AND DELIVERY',
    groups: [
      {
        fields: [
          'relevance_content_job',
          'relevance_topics_needs',
          'materials_organization',
          'examples_practical',
        ],
      },
    ],
  },
  {
    id: 'part2',
    title: 'PART II. RESOURCE SPEAKER/S',
    groups: [
      {
        heading: 'A. Mastery of Subject Matter',
        fields: ['knowledge_expertise', 'responded_queries', 'evidence_based', 'theory_practical'],
      },
      {
        heading: 'B. Delivery and Presentation Skills',
        fields: [
          'presentation_clear',
          'visual_aids',
          'pacing_timing',
          'encouraged_participation',
        ],
      },
      {
        heading: 'C. Personality and Professionalism',
        fields: ['confidence_feedback', 'courtesy_professionalism', 'rapport_participants'],
      },
    ],
  },
  {
    id: 'part3',
    title: 'PART III. LEARNING OUTCOMES AND APPLICATION',
    groups: [
      {
        fields: ['gained_knowledge', 'apply_learning', 'competence_improved', 'inspired_learning'],
      },
    ],
  },
  {
    id: 'part4',
    title: 'PART IV. TRAINING ENVIRONMENT AND LOGISTICS',
    groups: [
      {
        fields: [
          'venue_conducive',
          'av_equipment',
          'schedule_pacing',
          'meals_refreshments',
          'support_staff',
        ],
      },
    ],
  },
  {
    id: 'part5',
    title: 'PART V. OVERALL ASSESSMENT AND RECOMMENDATIONS',
    groups: [{ fields: ['overall_satisfaction', 'recommend_likelihood'] }],
  },
]
