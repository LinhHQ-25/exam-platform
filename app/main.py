from fastapi import FastAPI

app = FastAPI(title="Exam Platform")


@app.get("/")
def home():
    return {"message": "Exam Platform đang chạy"}