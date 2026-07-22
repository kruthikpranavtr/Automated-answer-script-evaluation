from modules.semantic_similarity import calculate_similarity

student = """
AI is the simulation of human intelligence.
"""

key = """
Artificial Intelligence is the simulation of human intelligence.
"""

score = calculate_similarity(student, key)

print(score)