"""RC434: River Academy curriculum/level routing foundation."""
LEVELS=("primary","lower_secondary","upper_secondary","university","adult_learning")
SUBJECTS={
 "primary":["language","mathematics","science","history","geography","art","music","civic_education","technology","physical_education"],
 "lower_secondary":["language","mathematics","science","history","geography","foreign_languages","art","music","civic_education","technology","physical_education"],
 "upper_secondary":["language","mathematics","physics","chemistry","biology","history","geography","philosophy","foreign_languages","informatics","economics","law_basics","arts"],
 "university":["humanities","social_sciences","natural_sciences","engineering","medicine","law","economics","mathematics","computer_science","arts","education","interdisciplinary"],
 "adult_learning":["literacy","languages","digital_skills","career_skills","financial_literacy","civic_education","science","wellbeing","arts"]
}
def curriculum(level):
 if level not in LEVELS:raise ValueError("unsupported learning level")
 return {"level":level,"subjects":list(SUBJECTS[level]),"format":"modular","locale":"user-selectable"}
def lesson(level,subject,title,objectives,content,exercises=()):
 catalog=curriculum(level)
 if subject not in catalog["subjects"]:raise ValueError("subject not in level catalogue")
 if not isinstance(title,str) or not title.strip():raise ValueError("title required")
 if not objectives or any(not isinstance(x,str) or not x.strip() for x in objectives):raise ValueError("objectives required")
 if not isinstance(content,str) or not content.strip():raise ValueError("content required")
 return {"level":level,"subject":subject,"title":title.strip(),"objectives":list(objectives),"content":content.strip(),"exercises":list(exercises),"assessment":"practice-feedback","source_note":"content can be teacher-curated or source-attributed; curriculum alignment must be reviewed"}
