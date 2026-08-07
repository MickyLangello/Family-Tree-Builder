"""Pydantic-схемы API. Формат совпадает с исходным data.json из neato.py."""
from __future__ import annotations

from typing import List, Optional

from pydantic import BaseModel, Field, field_validator, model_validator

FamilyEntry = List[List[str]]


class TreeData(BaseModel):
    """Raw family-tree payload as produced by the editor UI."""

    families: List[FamilyEntry] = Field(default_factory=list)
    males: List[str] = Field(default_factory=list)
    females: List[str] = Field(default_factory=list)

    @field_validator("families")
    @classmethod
    def validate_family_shape(cls, families: List[FamilyEntry]) -> List[FamilyEntry]:
        for index, entry in enumerate(families):
            if len(entry) != 2:
                raise ValueError(
                    f"families[{index}] must be a [parents, children] pair"
                )
            parents, children = entry
            if not (1 <= len(parents) <= 2):
                raise ValueError(
                    f"families[{index}]: parents must contain 1 or 2 names"
                )
            if len(parents) != len(set(parents)):
                raise ValueError(f"families[{index}]: duplicate parent name")
            if not isinstance(children, list):
                raise ValueError(f"families[{index}]: children must be a list")
        return families

    @model_validator(mode="after")
    def validate_gender_overlap_and_references(self) -> "TreeData":
        males, females = set(self.males), set(self.females)

        overlap = males & females
        if overlap:
            raise ValueError(
                "names cannot appear in both males and females: "
                + ", ".join(sorted(overlap))
            )

        known = males | females
        referenced: set[str] = set()
        for parents, children in self.families:
            referenced.update(parents)
            referenced.update(children)

        unknown = referenced - known
        if unknown:
            raise ValueError(
                "names used in families but missing from males/females: "
                + ", ".join(sorted(unknown))
            )
        return self


class RenderRequest(BaseModel):
    data: TreeData
    seed: Optional[int] = None
