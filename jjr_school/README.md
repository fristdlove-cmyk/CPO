# JJR - Portail scolaire (Flask + SQLite)

## Lancement local
```
python -m venv venv && source venv/bin/activate   # Windows : venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env   # facultatif ; ou exportez FINANCE_CODE, DIRECTION_CODE, ADMIN_CODE
python init_db.py      # cree jjr.db ; affiche les codes generes si non fournis
python app.py          # http://127.0.0.1:5000
```
Premier administrateur : inscrivez-vous en choisissant "Administrateur" et le code Administrateur.

## Deploiement Render
1. Poussez le projet sur GitHub.
2. Render > New > Blueprint > selectionnez le depot (render.yaml est detecte).
3. Renseignez FINANCE_CODE, DIRECTION_CODE, ADMIN_CODE (SECRET_KEY est genere automatiquement).
4. Le disque persistant (/var/data) conserve jjr.db ; il exige un plan payant. Sans disque, la base est effacee a chaque deploiement.
5. Les codes se modifient ensuite depuis le tableau de bord admin, sans toucher au code.
